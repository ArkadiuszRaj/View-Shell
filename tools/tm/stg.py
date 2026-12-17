"""View-Shell tools/tm/stg.py: one View program on the virtual screen, for one manual test case.

The program (its package or a checkout's command) starts with its own process group, its address
is read from what it prints ("listening on http://127.0.0.1:N/?k=…"), and Chromium opens it on
the Xvfb screen (DISPLAY :99, never the user's screen). See README.md beside this file.

    import sys; sys.path.insert(0, "<View-Shell>/tools/tm")
    from stg import Session
    with Session("/path/fits-viewer-1.7-x86_64.AppImage", port=5401, out=RUN + "/shots",
                 repo="/path/FITS-View", args=["image.fits"], lang="pl") as s:
        s.menu("Pomoc", "O programie")     # the menu bar, ☰ when folded
        s.shot("about")                     # out/about.png: look at it
        s.errors                            # pageerror and console.error of the page
        s.http("/api/about", key=False)     # (status, body) of a request of its own

What the program is started with: `start` and `url` given here, else the "tm" block of the
program's docs/about.json (repo=), else the family's: `--no-open --port {port}` and the address
after "listening on". {port} and {lang} are filled in. Needs python3 and playwright.
"""
import fcntl, glob, http.client, json, os, re, signal, socket, subprocess, time
from urllib.parse import urlsplit

FAMILY = {
    "start": ["--no-open", "--port", "{port}"],
    # Start View's urlInLog (src/shared/apps.ts): every program prints its address so
    "url": r"(?:listening on|pc-view [^:]*:)\s+(https?://\S+)",
}
DISPLAY = os.environ.get("STG_DISPLAY", ":99")
# the SSD of the repositories (sda) overheats: a session waits while it is HOT °C or more, until COOL
HOT, COOL = int(os.environ.get("STG_HOT", 67)), int(os.environ.get("STG_COOL", 62))  # as build-token
LOCK = os.environ.get("STG_LOCK", os.path.expanduser("~/.cache/view-tm.lock"))


def chromium():
    """STG_CHROME, else the newest ~/.cache/ms-playwright/chromium-<n>, else Playwright's own (None)"""
    if os.environ.get("STG_CHROME"):
        return os.environ["STG_CHROME"]
    found = glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome"))
    found.sort(key=lambda p: int(re.search(r"chromium-(\d+)", p).group(1)))
    return found[-1] if found else None


def disk_temp(dev=os.environ.get("STG_DISK", "sda")):
    """°C of the disk (drivetemp), None when it has no sensor"""
    for h in glob.glob("/sys/class/hwmon/hwmon*"):
        try:
            if open(h + "/name").read().strip() == "drivetemp" and os.path.exists(f"{h}/device/block/{dev}"):
                return int(open(h + "/temp1_input").read()) // 1000
        except OSError:
            pass
    return None


def tempwait(say=print):
    """wait while the disk is HOT °C or more, until it is COOL (before a session, before a heavy step)"""
    t = disk_temp()
    if t is None or t < HOT:
        return
    say(f"tempwait: disk {t} °C >= {HOT}, waiting for {COOL}")
    while (disk_temp() or 0) > COOL:
        time.sleep(20)
    say(f"tempwait: disk {disk_temp()} °C, on")


def local_copy(path, run=None):
    """a copy of a package off the SSD, in RAM (/dev/shm/view-tm/…), once: the sessions read it from there"""
    d = os.path.join(run or "/dev/shm/view-tm", "app")
    os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, os.path.basename(path))
    if not os.path.exists(dst) or os.path.getsize(dst) != os.path.getsize(path):
        import shutil
        shutil.copy2(path, dst)
    return dst


def tm_config(repo=None):
    """the family's defaults, then the "tm" block of <repo>/docs/about.json"""
    cfg = dict(FAMILY)
    f = repo and os.path.join(repo, "docs", "about.json")
    if f and os.path.exists(f):
        with open(f, encoding="utf-8") as fh:
            cfg.update(json.load(fh).get("tm") or {})
    return cfg


class Session:
    def __init__(self, app, port, out, repo=None, args=(), extra=(), start=None, url=None, lang=None,
                 width=1600, height=1000, has_touch=False, home=None, profile=None, wait=60):
        cfg = tm_config(repo)
        self.cmd = [app] if isinstance(app, str) else list(app)
        self.port, self.lang, self.wait = port, lang, wait
        self.out = os.path.abspath(out)
        run = os.path.dirname(self.out)
        self.home = os.path.abspath(home or os.environ.get("STG_HOME") or os.path.join(run, "home"))
        self.log = os.path.join(run, f"app-{port}.log")
        fill = lambda a: str(a).replace("{port}", str(port)).replace("{lang}", lang or "en")
        self.argv = self.cmd + [fill(a) for a in (*args, *(start or cfg["start"]), *extra)]
        self.url_re = url or cfg["url"]
        self.size, self.has_touch, self.profile = (width, height), has_touch, profile
        self.errors, self.console, self.proc, self.url = [], [], None, None
        os.makedirs(self.out, exist_ok=True)

    # -- the program
    def _start(self):
        if subprocess.run(["xdpyinfo", "-display", DISPLAY], capture_output=True).returncode:
            raise RuntimeError(f"no X server on {DISPLAY}: start Xvfb first (README.md)")
        with socket.socket() as so:
            if so.connect_ex(("127.0.0.1", self.port)) == 0:
                raise RuntimeError(f"port {self.port} is taken: use another of your range")
        os.makedirs(self.home, exist_ok=True)
        h = self.home
        env = dict(os.environ, DISPLAY=DISPLAY, BROWSER="true", HOME=h, XDG_CACHE_HOME=h + "/.cache",
                   XDG_CONFIG_HOME=h + "/.config", XDG_DATA_HOME=h + "/.local/share")
        with open(self.log, "w") as log:
            self.proc = subprocess.Popen(self.argv, stdout=log, stderr=subprocess.STDOUT, env=env, start_new_session=True)
        end = time.time() + self.wait
        while time.time() < end and self.proc.poll() is None:
            m = re.search(self.url_re, self.logtext())
            if m:
                self.url = (m.group(1) if m.groups() else m.group(0)).replace("://localhost:", "://127.0.0.1:")
                return
            time.sleep(0.25)
        raise RuntimeError(f"no address in the log ({self.log}):\n" + self.logtext()[-2000:])

    def logtext(self):
        with open(self.log, errors="replace") as fh:
            return fh.read()

    def alive(self):
        return self.proc is not None and self.proc.poll() is None

    def kill(self, sig=signal.SIGKILL):
        """the program's own process group only (TM-WSP-ERR-01): never anything else"""
        if self.alive():
            os.killpg(self.proc.pid, sig)
            self.proc.wait(10)

    # -- the page
    def _open(self):
        from playwright.sync_api import sync_playwright
        os.environ["DISPLAY"] = DISPLAY  # Chromium too: never the user's screen
        self.pw = sync_playwright().start()
        opts = dict(viewport={"width": self.size[0], "height": self.size[1]}, has_touch=self.has_touch,
                    accept_downloads=True, **({"locale": "pl-PL" if self.lang == "pl" else "en-US"} if self.lang else {}))
        if self.profile:  # the same browser storage from run to run (theme, language)
            self.browser = None
            self.ctx = self.pw.chromium.launch_persistent_context(self.profile, headless=False, executable_path=chromium(), **opts)
        else:
            self.browser = self.pw.chromium.launch(headless=False, executable_path=chromium())
            self.ctx = self.browser.new_context(**opts)
        self.page = self.ctx.new_page()
        self.page.on("pageerror", lambda e: self.errors.append(f"pageerror: {e}"))
        self.page.on("console", self._console)
        self.page.goto(self.url)
        try:
            self.page.wait_for_selector("[role=menubar]", timeout=15000)
        except Exception:
            pass  # a page without the family's menu bar: the screenshot says what is there
        self.page.wait_for_timeout(1000)

    def _console(self, m):
        self.console.append(f"{m.type}: {m.text}")
        if m.type == "error":
            self.errors.append(f"console: {m.text}")

    def shot(self, name, full=False):
        p = os.path.join(self.out, name + ".png")
        self.page.screenshot(path=p, full_page=full)
        return p

    def menu(self, *labels, wait=500):
        """click through the menu bar by the labels shown: menu("Help", "About"); ☰ when folded"""
        pg = self.page
        bar = pg.locator("[role=menubar]").first
        top = bar.locator(":scope > .top > button").filter(has_text=re.compile(rf"^\s*{re.escape(labels[0])}\s*$"))
        rest = labels
        if top.count():
            top.first.click()
            rest = labels[1:]
        else:
            bar.locator("[data-menu=all]").click()
        for label in rest:
            row = pg.locator(".menu [role^=menuitem]:visible").filter(
                has=pg.locator(".label", has_text=re.compile(rf"^\s*{re.escape(label)}")))
            row.first.click()
        pg.wait_for_timeout(wait)

    def text(self):
        return self.page.locator("body").inner_text()

    # -- requests of its own (TM-WSP-SEC-01)
    def http(self, path, headers=None, method="GET", key=True):
        """(status, body) of a request to the program; key=False leaves out ?k=/?t= of its address"""
        u = urlsplit(self.url)
        if key and u.query:
            path += ("&" if "?" in path else "?") + u.query
        c = http.client.HTTPConnection(u.hostname, u.port, timeout=10)
        try:
            c.request(method, path, headers=headers or {})
            r = c.getresponse()
            return r.status, r.read().decode("utf-8", "replace")
        finally:
            c.close()

    # -- one session at a time on this machine (the heat rule): a lock all agents share
    def __enter__(self):
        os.makedirs(os.path.dirname(LOCK), exist_ok=True)
        self._lock = open(LOCK, "w")
        fcntl.flock(self._lock, fcntl.LOCK_EX)
        tempwait()
        try:
            self._start()
            self._open()
        except BaseException:
            self.__exit__()
            raise
        return self

    def __exit__(self, *exc):
        try:
            if getattr(self, "ctx", None):
                self.ctx.close()
            if getattr(self, "browser", None):
                self.browser.close()
            if getattr(self, "pw", None):
                self.pw.stop()
        finally:
            try:
                if self.alive():
                    os.killpg(self.proc.pid, signal.SIGTERM)
                    self.proc.wait(5)
            except Exception:
                try:
                    os.killpg(self.proc.pid, signal.SIGKILL)
                except Exception:
                    pass
            fcntl.flock(self._lock, fcntl.LOCK_UN)
            self._lock.close()


if __name__ == "__main__":  # a smoke test: python3 stg.py --port N --out DIR [--repo R] -- APP [ARGS]
    import sys
    if sys.argv[1:] == ["--tempwait"]:  # python3 stg.py --tempwait: before a heavy step outside a session
        tempwait()
        sys.exit(0)
    import argparse
    a = argparse.ArgumentParser(description="start a View program on Xvfb, take one screenshot")
    a.add_argument("--port", type=int, required=True)
    a.add_argument("--out", required=True)
    a.add_argument("--repo")
    a.add_argument("--lang")
    a.add_argument("app", nargs=argparse.REMAINDER)
    o = a.parse_args()
    app = [x for x in o.app if x != "--"]
    with Session(app[0], o.port, o.out, repo=o.repo, args=app[1:], lang=o.lang) as s:
        print("url:", s.url)
        print("shot:", s.shot("start"))
        print("errors:", s.errors or "none")
