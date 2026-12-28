// launcher.c: the program of "<App name>.app" on macOS, the counterpart of a program's
// packaging/windows/launcher.c; one for every View program (View-Shell tools/macapp/, built by
// mk_macapp.sh). Plain C over the Objective-C runtime (AppKit and WebKit opened with dlopen), so
// that it is built on Linux with zig and no SDK of Apple:
//   zig cc -target aarch64-macos.12.0 -O2 -DAPP_ID=\"cad-viewer\" -DAPP_NAME=\"CAD View\"
//       -o cad-viewer launcher.c
//
// <App>.app/Contents/MacOS/<id> [arguments]
//   Starts the server, Contents/Resources/lib/<id>/node/bin/node .../bin/<id>.js --no-open
//   [arguments], and shows the address it prints in a window of its own: WKWebView, the engine
//   of Safari that is part of macOS. One program, one window, its icon in the Dock:
//   - the server is in a process group of its own, ended (SIGTERM) when this program ends; should
//     this one end abruptly, the server sees it (VIEW_LAUNCHER_PID, View-Shell server/launcher.ts)
//     and ends too
//   - what the server prints goes to ~/.cache/<id>/<id>.log (or $VIEW_LAUNCHER_LOG); an error
//     before any page: said
//   - the server ends (an error): the window closes
//   - links elsewhere (GitHub, target=_blank): the default browser; window.open of the page's own
//     address: another window of this program (SELforge's New window)
//   - the page's file window (<input type=file>, a folder too), alert, confirm and prompt: the
//     panels of macOS; its downloads (the export): ~/Downloads, as Safari does
//   - what the server prints also goes to this program's own output: a program that started the
//     app's executable (Start View) reads the address there, as from the server itself
//   - --version, -v, --help, -h: the server's answer on this program's output, no window (Start
//     View asks every program for its version)
//   - the mark of a download (com.apple.quarantine) taken off the bundle at the start: macOS asked
//     already, when the app was opened the first time (Privacy & Security, Open Anyway)
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <mach-o/dyld.h>
#include <pthread.h>
#include <signal.h>
#include <spawn.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

#ifndef APP_ID
#error "APP_ID (\"cad-viewer\": the folder of lib/) and APP_NAME (\"CAD View\") come from the compiler"
#endif

extern char **environ;

// ---- the Objective-C runtime, through dlsym ------------------------------------------------

typedef void *id;
typedef void *SEL;
typedef void *Class;
typedef void (*IMP)(void);
typedef struct { double x, y, w, h; } Rect;
typedef struct { double w, h; } Size;
typedef unsigned char BOOL_;

static id (*objc_getClass_)(const char *);
static SEL (*sel_registerName_)(const char *);
static void *objc_msgSend_;
static Class (*objc_allocateClassPair_)(Class, const char *, size_t);
static BOOL_ (*class_addMethod_)(Class, SEL, IMP, const char *);
static void (*objc_registerClassPair_)(Class);
static void *(*objc_getProtocol_)(const char *);
static BOOL_ (*class_addProtocol_)(Class, void *);
static void *(*objc_autoreleasePoolPush_)(void);

// objc_msgSend called as the function it stands for: its exact prototype at every call (arm64
// passes the arguments of a variadic function elsewhere)
#define MSG(ret, ...) ((ret(*)(id, SEL, ##__VA_ARGS__))objc_msgSend_)
#define CLS(name) objc_getClass_(name)
#define SL(name) sel_registerName_(name)

static id str(const char *s) { return MSG(id, const char *)(CLS("NSString"), SL("stringWithUTF8String:"), s ? s : ""); }
static const char *cstr(id s) { return s ? MSG(const char *)(s, SL("UTF8String")) : NULL; }
static id call(id o, const char *sel) { return MSG(id)(o, SL(sel)); }
static id make(const char *cls) { return call(call(CLS(cls), "alloc"), "init"); }
static BOOL_ responds(id o, const char *sel) { return o && MSG(BOOL_, SEL)(o, SL("respondsToSelector:"), SL(sel)); }

// a block given to a method of ours (a completion handler): its function is at offset 16
struct Block { void *isa; int flags, reserved; void *invoke; };
#define INVOKE(block, ...) ((void (*)(struct Block *, ##__VA_ARGS__))((struct Block *)(block))->invoke)

// ---- the state -----------------------------------------------------------------------------

static char resources[PATH_MAX], bundle[PATH_MAX], logpath[PATH_MAX];
static FILE *logfile;
static char tail[2048]; // the last lines of the server: what is said when it fails to start
static size_t tailn;
static pid_t server;
static int sawUrl;
static char *url; // the address shown
static id app, window, webview, delegate;
static int polish;

static const char *L(const char *en, const char *pl) { return polish ? pl : en; }

static void note(const char *fmt, ...)
{
    if(!logfile) return;
    va_list ap;
    va_start(ap, fmt);
    fputs("launcher: ", logfile);
    vfprintf(logfile, fmt, ap);
    fputc('\n', logfile);
    fflush(logfile);
    va_end(ap);
}

static void alert(const char *title, const char *text)
{
    id a = make("NSAlert");
    MSG(void, id)(a, SL("setMessageText:"), str(title));
    MSG(void, id)(a, SL("setInformativeText:"), str(text));
    MSG(void, BOOL_)(app, SL("activateIgnoringOtherApps:"), 1);
    MSG(long)(a, SL("runModal"));
}

// ---- the server ----------------------------------------------------------------------------

static void on_url(void *u);
static void on_ended(void *code);
// libdispatch (libSystem): the main queue, to which the reader thread hands what it saw
extern struct dispatch_queue_s _dispatch_main_q;
extern void dispatch_async_f(void *queue, void *context, void (*work)(void *));

static void line(const char *s)
{
    if(sawUrl) return;
    const char *m = strstr(s, "listening on http");
    if(m) m += 13;
    else if((m = strstr(s, "already running on http"))) m += 19;
    if(!m) return;
    sawUrl = 1;
    dispatch_async_f(&_dispatch_main_q, strndup(m, strcspn(m, " \t\r\n")), on_url);
}

static void *reader(void *arg)
{
    int fd = (int)(long)arg;
    static char buf[4096], ln[8192];
    size_t lnn = 0;
    ssize_t n;
    while((n = read(fd, buf, sizeof(buf))) > 0 || (n < 0 && errno == EINTR)) {
        if(n <= 0) continue;
        if(logfile) { fwrite(buf, 1, (size_t)n, logfile); fflush(logfile); }
        // the output of this program too (/dev/null when the Finder or the Dock opened it)
        if(write(1, buf, (size_t)n) < 0) {}
        for(ssize_t i = 0; i < n; i++) {
            if(tailn == sizeof(tail) - 1) { memmove(tail, tail + 512, tailn - 512); tailn -= 512; }
            tail[tailn++] = buf[i];
            if(buf[i] == '\n' || lnn == sizeof(ln) - 1) { ln[lnn] = 0; line(ln); lnn = 0; }
            else ln[lnn++] = buf[i];
        }
    }
    // the pipe is closed: the server ended
    int status = 0;
    while(waitpid(server, &status, 0) < 0 && errno == EINTR) {}
    long code = WIFEXITED(status) ? WEXITSTATUS(status) : 128 + (WIFSIGNALED(status) ? WTERMSIG(status) : 0);
    dispatch_async_f(&_dispatch_main_q, (void *)code, on_ended);
    return NULL;
}

static int start_server(int argc, char **argv)
{
    char node[PATH_MAX], script[PATH_MAX];
    snprintf(node, sizeof(node), "%s/lib/%s/node/bin/node", resources, APP_ID);
    snprintf(script, sizeof(script), "%s/lib/%s/bin/%s.js", resources, APP_ID, APP_ID);
    if(access(node, X_OK) || access(script, R_OK)) {
        char text[3 * PATH_MAX];
        snprintf(text, sizeof(text), L("The application is not complete, missing:\n%s\nor\n%s\n\nDownload it and copy it to Applications again.",
                                       "Aplikacja jest niekompletna, brakuje:\n%s\nlub\n%s\n\nPobierz ją i skopiuj do Aplikacji ponownie."), node, script);
        alert(APP_NAME, text);
        return 0;
    }
    char *args[64];
    int k = 0;
    args[k++] = node;
    args[k++] = script;
    args[k++] = "--no-open";
    // what the Finder adds (-psn_…: an old serial number of the process), and our own, left out
    for(int i = 1; i < argc && k < 63; i++)
        if(strncmp(argv[i], "-psn_", 5) && strcmp(argv[i], "--app") && strcmp(argv[i], "--no-open")) args[k++] = argv[i];
    args[k] = NULL;

    int fds[2];
    if(pipe(fds)) return 0;
    fcntl(fds[0], F_SETFD, FD_CLOEXEC);
    posix_spawn_file_actions_t fa;
    posix_spawn_file_actions_init(&fa);
    posix_spawn_file_actions_addopen(&fa, 0, "/dev/null", O_RDONLY, 0);
    posix_spawn_file_actions_adddup2(&fa, fds[1], 1);
    posix_spawn_file_actions_adddup2(&fa, fds[1], 2);
    posix_spawn_file_actions_addclose(&fa, fds[1]);
    posix_spawnattr_t at;
    posix_spawnattr_init(&at);
    // a process group of its own: it, and the programs it runs (ciq-worker, ...), ended together
    posix_spawnattr_setflags(&at, POSIX_SPAWN_SETPGROUP);
    posix_spawnattr_setpgroup(&at, 0);
    // the server knows this program: it ends when this one is gone (View-Shell server/launcher.ts)
    char pid[32];
    snprintf(pid, sizeof(pid), "%d", (int)getpid());
    setenv("VIEW_LAUNCHER_PID", pid, 1);
    int err = posix_spawn(&server, node, &fa, &at, args, environ);
    posix_spawn_file_actions_destroy(&fa);
    posix_spawnattr_destroy(&at);
    close(fds[1]);
    if(err) {
        char text[PATH_MAX + 200];
        snprintf(text, sizeof(text), L("The server could not be started (%s):\n%s", "Nie udało się uruchomić serwera (%s):\n%s"), strerror(err), node);
        alert(APP_NAME, text);
        close(fds[0]);
        return 0;
    }
    note("server %d: %s %s", (int)server, node, script);
    pthread_t t;
    pthread_create(&t, NULL, reader, (void *)(long)fds[0]);
    pthread_detach(t);
    return 1;
}

static void stop_server(void)
{
    if(server > 0) kill(-server, SIGTERM);
}

// ---- the window ----------------------------------------------------------------------------

/** an address of the page itself: the server's, or blob:, data:, about: */
static int own(const char *u)
{
    if(!u) return 0;
    if(!strncmp(u, "blob:", 5) || !strncmp(u, "data:", 5) || !strncmp(u, "about:", 6)) return 1;
    if(!url) return 0;
    const char *h = strstr(url, "://");
    if(!h) return 0;
    size_t n = strcspn(h + 3, "/?#") + (size_t)(h + 3 - url); // http://127.0.0.1:port
    return !strncmp(u, url, n) && (u[n] == 0 || u[n] == '/' || u[n] == '?' || u[n] == '#');
}

/** a web address to the default browser; anything else (file:, another application's scheme) not */
static void open_elsewhere(const char *u)
{
    if(!strncasecmp(u, "https://", 8) || !strncasecmp(u, "http://", 7) || !strncasecmp(u, "mailto:", 7)) {
        id nsurl = MSG(id, id)(CLS("NSURL"), SL("URLWithString:"), str(u));
        if(nsurl) MSG(BOOL_, id)(call(CLS("NSWorkspace"), "sharedWorkspace"), SL("openURL:"), nsurl);
    } else note("not opened (not a web address): %.200s", u);
}

static const char *url_of_action(id action)
{
    return cstr(call(call(call(action, "request"), "URL"), "absoluteString"));
}

static void on_url(void *u)
{
    url = u;
    note("the window on %s", url);
    id nsurl = MSG(id, id)(CLS("NSURL"), SL("URLWithString:"), str(url));
    MSG(id, id)(webview, SL("loadRequest:"), MSG(id, id)(CLS("NSURLRequest"), SL("requestWithURL:"), nsurl));
}

static void on_ended(void *code)
{
    long c = (long)code;
    note("the server ended (%ld)", c);
    server = 0;
    if(!url) {
        char text[sizeof(tail) + 512];
        tail[tailn] = 0;
        snprintf(text, sizeof(text), L("The server ended before the page opened (code %ld).\n\n%s\n\nThe log: %s",
                                       "Serwer zakończył się przed otwarciem strony (kod %ld).\n\n%s\n\nDziennik: %s"), c, tail, logpath);
        alert(APP_NAME, text);
    }
    MSG(void, id)(app, SL("terminate:"), NULL);
}

// the delegate of the application, the window, the web view and its downloads: one object

static BOOL_ last_window_closed(id self, SEL s, id sender) { (void)self; (void)s; (void)sender; return 1; }
static void will_terminate(id self, SEL s, id n) { (void)self; (void)s; (void)n; stop_server(); }

static void title_changed(id self, SEL s, id keyPath, id object, id change, void *context)
{
    (void)self; (void)s; (void)keyPath; (void)change; (void)context;
    // the web view of any window: the title of its own
    id w = call(object, "window");
    if(!w) return;
    id title = call(object, "title");
    const char *t = cstr(title);
    MSG(void, id)(w, SL("setTitle:"), t && *t ? title : str(APP_NAME));
}

enum { POLICY_CANCEL = 0, POLICY_ALLOW = 1, POLICY_DOWNLOAD = 2 };

static void decide_action(id self, SEL s, id wv, id action, void *handler)
{
    (void)self; (void)s; (void)wv;
    const char *u = url_of_action(action);
    long policy = POLICY_ALLOW;
    if(responds(action, "shouldPerformDownload") && MSG(BOOL_)(action, SL("shouldPerformDownload"))) policy = POLICY_DOWNLOAD;
    else if(!own(u)) {
        open_elsewhere(u ? u : "");
        policy = POLICY_CANCEL;
    }
    INVOKE(handler, long)(handler, policy);
}

static void decide_response(id self, SEL s, id wv, id response, void *handler)
{
    (void)self; (void)s; (void)wv;
    INVOKE(handler, long)(handler, MSG(BOOL_)(response, SL("canShowMIMEType")) ? POLICY_ALLOW : POLICY_DOWNLOAD);
}

static void became_download(id self, SEL s, id wv, id what, id download)
{
    (void)s; (void)wv; (void)what;
    MSG(void, id)(download, SL("setDelegate:"), self);
}

static struct { id download; char path[PATH_MAX]; } downloads[16];

static void download_destination(id self, SEL s, id download, id response, id suggested, void *handler)
{
    (void)self; (void)s; (void)response;
    const char *home = getenv("HOME");
    const char *name = cstr(suggested);
    if(!name || !*name || strchr(name, '/')) name = "download";
    char path[PATH_MAX];
    // a free name, as Safari does: photo.tiff, photo-2.tiff, ...
    const char *dot = strrchr(name, '.');
    int stem = dot && dot != name ? (int)(dot - name) : (int)strlen(name);
    snprintf(path, sizeof(path), "%s/Downloads/%s", home ? home : "/tmp", name);
    for(int i = 2; access(path, F_OK) == 0 && i < 10000; i++)
        snprintf(path, sizeof(path), "%s/Downloads/%.*s-%d%s", home ? home : "/tmp", stem, name, i, name + stem);
    static int next;
    downloads[next].download = download;
    snprintf(downloads[next].path, PATH_MAX, "%s", path);
    next = (next + 1) % 16;
    note("download: %s", path);
    INVOKE(handler, id)(handler, MSG(id, id)(CLS("NSURL"), SL("fileURLWithPath:"), str(path)));
}

static void download_finished(id self, SEL s, id download)
{
    (void)self; (void)s;
    for(int i = 0; i < 16; i++)
        if(downloads[i].download == download) {
            // the stack of Downloads in the Dock bounces, as after a download of Safari
            MSG(void, id, id)(call(CLS("NSDistributedNotificationCenter"), "defaultCenter"), SL("postNotificationName:object:"),
                              str("com.apple.DownloadFileFinished"), str(downloads[i].path));
            downloads[i].download = NULL;
        }
}

static void download_failed(id self, SEL s, id download, id error, id resume)
{
    (void)self; (void)s; (void)download; (void)resume;
    note("download failed: %s", cstr(call(error, "localizedDescription")));
}

static void open_panel(id self, SEL s, id wv, id params, id frame, void *handler)
{
    (void)self; (void)s; (void)wv; (void)frame;
    id panel = call(CLS("NSOpenPanel"), "openPanel");
    BOOL_ folders = responds(params, "allowsDirectories") && MSG(BOOL_)(params, SL("allowsDirectories"));
    MSG(void, BOOL_)(panel, SL("setCanChooseFiles:"), !folders);
    MSG(void, BOOL_)(panel, SL("setCanChooseDirectories:"), folders);
    MSG(void, BOOL_)(panel, SL("setAllowsMultipleSelection:"), MSG(BOOL_)(params, SL("allowsMultipleSelection")));
    long r = MSG(long)(panel, SL("runModal"));
    INVOKE(handler, id)(handler, r == 1 ? call(panel, "URLs") : NULL);
}

static id page_alert(const char *message, int buttons)
{
    id a = make("NSAlert");
    MSG(void, id)(a, SL("setMessageText:"), str(APP_NAME));
    MSG(void, id)(a, SL("setInformativeText:"), str(message));
    if(buttons) {
        MSG(id, id)(a, SL("addButtonWithTitle:"), str("OK"));
        MSG(id, id)(a, SL("addButtonWithTitle:"), str(L("Cancel", "Anuluj")));
    }
    return a;
}

static void js_alert(id self, SEL s, id wv, id message, id frame, void *handler)
{
    (void)self; (void)s; (void)wv; (void)frame;
    MSG(long)(page_alert(cstr(message), 0), SL("runModal"));
    INVOKE(handler)(handler);
}

static void js_confirm(id self, SEL s, id wv, id message, id frame, void *handler)
{
    (void)self; (void)s; (void)wv; (void)frame;
    long r = MSG(long)(page_alert(cstr(message), 1), SL("runModal"));
    INVOKE(handler, BOOL_)(handler, r == 1000); // NSAlertFirstButtonReturn
}

static void js_prompt(id self, SEL s, id wv, id prompt, id text, id frame, void *handler)
{
    (void)self; (void)s; (void)wv; (void)frame;
    id a = page_alert(cstr(prompt), 1);
    id field = MSG(id, Rect)(call(CLS("NSTextField"), "alloc"), SL("initWithFrame:"), (Rect){ 0, 0, 300, 24 });
    MSG(void, id)(field, SL("setStringValue:"), text ? text : str(""));
    MSG(void, id)(a, SL("setAccessoryView:"), field);
    MSG(void, id)(call(a, "window"), SL("setInitialFirstResponder:"), field);
    long r = MSG(long)(a, SL("runModal"));
    INVOKE(handler, id)(handler, r == 1000 ? call(field, "stringValue") : NULL);
}

static id open_window(id config, id after);

/** window.open of the page: its own address another window of this program (SELforge's New
 *  window), one elsewhere the default browser */
static id new_webview(id self, SEL s, id wv, id config, id action, id features)
{
    (void)self; (void)s; (void)features;
    const char *u = url_of_action(action);
    if(u && (!strncmp(u, "http://", 7) || !strncmp(u, "https://", 8)) && own(u)) {
        note("another window: %.200s", u);
        return open_window(config, call(wv, "window"));
    }
    if(u && !own(u)) open_elsewhere(u);
    else note("a window of the page not opened: %.200s", u ? u : "");
    return NULL;
}

static void page_closed(id self, SEL s, id wv) { (void)self; (void)s; MSG(void, id)(call(wv, "window"), SL("performClose:"), NULL); }

static void page_crashed(id self, SEL s, id wv)
{
    (void)self; (void)s;
    note("the page ended: loaded again");
    call(wv, "reload");
}

static void add(Class c, const char *sel, void *fn, const char *types) { class_addMethod_(c, SL(sel), (IMP)fn, types); }

static id make_delegate(void)
{
    Class c = objc_allocateClassPair_(CLS("NSObject"), APP_ID "-delegate", 0);
    add(c, "applicationShouldTerminateAfterLastWindowClosed:", last_window_closed, "c@:@");
    add(c, "applicationWillTerminate:", will_terminate, "v@:@");
    add(c, "observeValueForKeyPath:ofObject:change:context:", title_changed, "v@:@@@^v");
    add(c, "webView:decidePolicyForNavigationAction:decisionHandler:", decide_action, "v@:@@@?");
    add(c, "webView:decidePolicyForNavigationResponse:decisionHandler:", decide_response, "v@:@@@?");
    add(c, "webView:navigationAction:didBecomeDownload:", became_download, "v@:@@@");
    add(c, "webView:navigationResponse:didBecomeDownload:", became_download, "v@:@@@");
    add(c, "webViewWebContentProcessDidTerminate:", page_crashed, "v@:@");
    add(c, "download:decideDestinationUsingResponse:suggestedFilename:completionHandler:", download_destination, "v@:@@@@?");
    add(c, "downloadDidFinish:", download_finished, "v@:@");
    add(c, "download:didFailWithError:resumeData:", download_failed, "v@:@@@");
    add(c, "webView:runOpenPanelWithParameters:initiatedByFrame:completionHandler:", open_panel, "v@:@@@@?");
    add(c, "webView:runJavaScriptAlertPanelWithMessage:initiatedByFrame:completionHandler:", js_alert, "v@:@@@@?");
    add(c, "webView:runJavaScriptConfirmPanelWithMessage:initiatedByFrame:completionHandler:", js_confirm, "v@:@@@@?");
    add(c, "webView:runJavaScriptTextInputPanelWithPrompt:defaultText:initiatedByFrame:completionHandler:", js_prompt, "v@:@@@@@?");
    add(c, "webView:createWebViewWithConfiguration:forNavigationAction:windowFeatures:", new_webview, "@@:@@@@");
    add(c, "webViewDidClose:", page_closed, "v@:@");
    const char *protocols[] = { "NSApplicationDelegate", "NSWindowDelegate", "WKNavigationDelegate", "WKUIDelegate", "WKDownloadDelegate" };
    for(size_t i = 0; i < sizeof(protocols) / sizeof(*protocols); i++) {
        void *p = objc_getProtocol_(protocols[i]);
        if(p) class_addProtocol_(c, p);
    }
    objc_registerClassPair_(c);
    return make(APP_ID "-delegate");
}

static id item(id menu, const char *title, const char *action, const char *key, unsigned long mods)
{
    id i = MSG(id, id, SEL, id)(menu, SL("addItemWithTitle:action:keyEquivalent:"), str(title), action ? SL(action) : NULL, str(key));
    if(mods) MSG(void, unsigned long)(i, SL("setKeyEquivalentModifierMask:"), mods);
    return i;
}

static id submenu(id bar, const char *title)
{
    id m = MSG(id, id)(call(CLS("NSMenu"), "alloc"), SL("initWithTitle:"), str(title));
    MSG(void, id)(item(bar, title, NULL, "", 0), SL("setSubmenu:"), m);
    return m;
}

enum { CMD = 1UL << 20, OPT = 1UL << 19, CTRL = 1UL << 18 };

static void make_menu(void)
{
    id bar = make("NSMenu");
    id m = submenu(bar, APP_NAME);
    char t[128];
    snprintf(t, sizeof(t), L("Hide %s", "Ukryj %s"), APP_NAME);
    item(m, t, "hide:", "h", 0);
    item(m, L("Hide Others", "Ukryj pozostałe"), "hideOtherApplications:", "h", CMD | OPT);
    item(m, L("Show All", "Pokaż wszystkie"), "unhideAllApplications:", "", 0);
    MSG(void, id)(m, SL("addItem:"), call(CLS("NSMenuItem"), "separatorItem"));
    snprintf(t, sizeof(t), L("Quit %s", "Zakończ %s"), APP_NAME);
    item(m, t, "terminate:", "q", 0);
    // the keys of the text fields of the page (the page has its own Undo, Ctrl/Cmd+Z)
    m = submenu(bar, L("Edit", "Edycja"));
    item(m, L("Cut", "Wytnij"), "cut:", "x", 0);
    item(m, L("Copy", "Kopiuj"), "copy:", "c", 0);
    item(m, L("Paste", "Wklej"), "paste:", "v", 0);
    item(m, L("Select All", "Zaznacz wszystko"), "selectAll:", "a", 0);
    m = submenu(bar, L("Window", "Okno"));
    item(m, L("Minimize", "Minimalizuj"), "performMiniaturize:", "m", 0);
    item(m, L("Zoom", "Powiększ"), "performZoom:", "", 0);
    item(m, L("Enter Full Screen", "Pełny ekran"), "toggleFullScreen:", "f", CMD | CTRL);
    // of the web view itself: a way back when the page is blank and answers nothing
    item(m, L("Reload the Window", "Wczytaj okno ponownie"), "reload:", "r", CMD | OPT);
    MSG(void, id)(app, SL("setMainMenu:"), bar);
    MSG(void, id)(app, SL("setWindowsMenu:"), m);
}

/**
 * A window and its web view: the first one (after: NULL), its place kept by name; another one
 * (window.open of the page: WebKit's configuration given, WebKit loads the address) a step below
 * and right of `after`. Each one is kept to the end (not released when closed).
 */
/** the frame of a window: a struct of 32 bytes, returned through objc_msgSend_stret on x86_64 */
static Rect frame_of(id w)
{
#if defined(__x86_64__)
    static void (*stret)(Rect *, id, SEL);
    if(!stret) *(void **)&stret = dlsym(RTLD_DEFAULT, "objc_msgSend_stret");
    Rect r = { 0, 0, 1400, 900 };
    if(stret) stret(&r, w, SL("frame"));
    return r;
#else
    return MSG(Rect)(w, SL("frame"));
#endif
}

static id open_window(id config, id after)
{
    Rect r = { 0, 0, 1400, 900 };
    id wv = MSG(id, Rect, id)(call(CLS("WKWebView"), "alloc"), SL("initWithFrame:configuration:"), r, config);
    MSG(void, id)(wv, SL("setNavigationDelegate:"), delegate);
    MSG(void, id)(wv, SL("setUIDelegate:"), delegate);
    // Safari › Develop can inspect the page (macOS 13.3 and later)
    if(responds(wv, "setInspectable:")) MSG(void, BOOL_)(wv, SL("setInspectable:"), 1);
    MSG(void, id, id, unsigned long, void *)(wv, SL("addObserver:forKeyPath:options:context:"), delegate, str("title"), 1, NULL);

    // titled, closable, miniaturizable, resizable; buffered
    id w = MSG(id, Rect, unsigned long, unsigned long, BOOL_)(call(CLS("NSWindow"), "alloc"), SL("initWithContentRect:styleMask:backing:defer:"), r, 15, 2, 0);
    MSG(void, BOOL_)(w, SL("setReleasedWhenClosed:"), 0);
    MSG(void, long)(w, SL("setTabbingMode:"), 2); // no tabs
    MSG(void, id)(w, SL("setTitle:"), str(APP_NAME));
    MSG(void, Size)(w, SL("setContentMinSize:"), (Size){ 800, 560 });
    MSG(void, id)(w, SL("setContentView:"), wv);
    if(after) {
        Rect f = frame_of(after);
        MSG(void, Rect, BOOL_)(w, SL("setFrame:display:"), f, 0);
        // the top left corner of the other one, 24 points right and down
        MSG(void, Size)(w, SL("setFrameTopLeftPoint:"), (Size){ f.x + 24, f.y + f.h - 24 });
    } else {
        // where it was the last time
        if(!MSG(BOOL_, id)(w, SL("setFrameUsingName:"), str(APP_NAME))) call(w, "center");
        MSG(BOOL_, id)(w, SL("setFrameAutosaveName:"), str(APP_NAME));
    }
    MSG(void, id)(w, SL("makeKeyAndOrderFront:"), NULL);
    MSG(void, BOOL_)(app, SL("activateIgnoringOtherApps:"), 1);
    return wv;
}

static void make_window(void)
{
    id config = make("WKWebViewConfiguration");
    id prefs = call(config, "preferences");
    if(responds(prefs, "setElementFullscreenEnabled:")) MSG(void, BOOL_)(prefs, SL("setElementFullscreenEnabled:"), 1);
    webview = open_window(config, NULL);
    window = call(webview, "window");
}

// ---- the start -----------------------------------------------------------------------------

static int load_runtime(void)
{
    void *objc = dlopen("/usr/lib/libobjc.A.dylib", RTLD_NOW);
    if(!objc || !dlopen("/System/Library/Frameworks/AppKit.framework/AppKit", RTLD_NOW) ||
       !dlopen("/System/Library/Frameworks/WebKit.framework/WebKit", RTLD_NOW)) return 0;
#define SYM(name) if(!(*(void **)&name##_ = dlsym(objc, #name))) return 0
    SYM(objc_getClass); SYM(sel_registerName); SYM(objc_msgSend); SYM(objc_allocateClassPair); SYM(class_addMethod);
    SYM(objc_registerClassPair); SYM(objc_getProtocol); SYM(class_addProtocol); SYM(objc_autoreleasePoolPush);
#undef SYM
    return 1;
}

static void mkdirs(char *path)
{
    for(char *p = path + 1; *p; p++)
        if(*p == '/') { *p = 0; mkdir(path, 0755); *p = '/'; }
    mkdir(path, 0755);
}

// the mark of a download off the bundle: what it runs (node, ciq-worker) is not asked about again
static void unquarantine(void)
{
    char *args[] = { "/usr/bin/xattr", "-dr", "com.apple.quarantine", bundle, NULL };
    pid_t p;
    posix_spawn_file_actions_t fa;
    posix_spawn_file_actions_init(&fa);
    posix_spawn_file_actions_addopen(&fa, 1, "/dev/null", O_WRONLY, 0);
    posix_spawn_file_actions_addopen(&fa, 2, "/dev/null", O_WRONLY, 0);
    if(!posix_spawn(&p, args[0], &fa, NULL, args, environ)) while(waitpid(p, NULL, 0) < 0 && errno == EINTR) {}
    posix_spawn_file_actions_destroy(&fa);
}

int main(int argc, char **argv)
{
    signal(SIGPIPE, SIG_IGN);
    // Contents/MacOS/<id> → Contents/Resources, and the bundle
    char exe[PATH_MAX], real[PATH_MAX];
    uint32_t n = sizeof(exe);
    if(_NSGetExecutablePath(exe, &n) || !realpath(exe, real)) return 1;
    *strrchr(real, '/') = 0; // Contents/MacOS
    *strrchr(real, '/') = 0; // Contents
    snprintf(resources, sizeof(resources), "%s/Resources", real);
    *strrchr(real, '/') = 0;
    snprintf(bundle, sizeof(bundle), "%s", real);

    // asked, not opened (Start View asks for the version): the server answers here, no window
    for(int i = 1; i < argc; i++)
        if(!strcmp(argv[i], "--version") || !strcmp(argv[i], "-v") || !strcmp(argv[i], "--help") || !strcmp(argv[i], "-h")) {
            char node[PATH_MAX], script[PATH_MAX];
            snprintf(node, sizeof(node), "%s/lib/%s/node/bin/node", resources, APP_ID);
            snprintf(script, sizeof(script), "%s/lib/%s/bin/%s.js", resources, APP_ID, APP_ID);
            char *args[64];
            int k = 0;
            args[k++] = node;
            args[k++] = script;
            for(int j = 1; j < argc && k < 63; j++) args[k++] = argv[j];
            args[k] = NULL;
            execv(node, args);
            fprintf(stderr, "%s: %s\n", node, strerror(errno));
            return 1;
        }

    const char *home = getenv("HOME");
    const char *cache = getenv("XDG_CACHE_HOME");
    char dir[PATH_MAX];
    if(cache && *cache) snprintf(dir, sizeof(dir), "%s/%s", cache, APP_ID);
    else snprintf(dir, sizeof(dir), "%s/.cache/%s", home ? home : "/tmp", APP_ID);
    mkdirs(dir);
    snprintf(logpath, sizeof(logpath), "%s/%s.log", dir, APP_ID);
    // another log, named by who started this one (Start View's SELstart: this same program with
    // --set sel, whose log must not take the place of Start View's own); not passed on
    const char *other = getenv("VIEW_LAUNCHER_LOG");
    if(other && *other) snprintf(logpath, sizeof(logpath), "%s", other);
    unsetenv("VIEW_LAUNCHER_LOG");
    logfile = fopen(logpath, "w");

    if(!load_runtime()) { note("no AppKit or WebKit"); return 1; }
    objc_autoreleasePoolPush_();
    id lang = call(call(CLS("NSLocale"), "preferredLanguages"), "firstObject");
    polish = lang && !strncmp(cstr(lang), "pl", 2);

    unquarantine();
    app = call(CLS("NSApplication"), "sharedApplication");
    MSG(BOOL_, long)(app, SL("setActivationPolicy:"), 0); // regular: the Dock, the menu bar
    delegate = make_delegate();
    MSG(void, id)(app, SL("setDelegate:"), delegate);
    make_menu();
    make_window();
    if(!start_server(argc, argv)) return 1;
    call(app, "run");
    stop_server();
    return 0;
}
