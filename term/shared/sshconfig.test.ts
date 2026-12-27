import { describe, expect, it } from "vitest";
import { configuredHosts, dropHost, hostMatches, ownBlocks, parseSshConfig, putHost, resolveHost, SELFORGE_MARK } from "./sshconfig";

const CONFIG = `
# global
ServerAliveInterval 30

Host lyra
    HostName 192.168.1.50
    User root
    Port 2222
    IdentityFile ~/.ssh/lyra_key

Host build "quoted name"
  HostName build.example.com
  ProxyJump lyra
  ForwardAgent yes

Host *.lan !nas.lan
  User pi
  ForwardX11 yes

Host *
  User of
  IdentityFile ~/.ssh/id_ed25519

Match host foo
  User nobody
`;

describe("ssh config", () => {
  const blocks = parseSshConfig(CONFIG);
  it("lists the hosts without wildcards", () => {
    expect(configuredHosts(blocks)).toEqual(["lyra", "build", "quoted name"]);
  });
  it("first value wins, IdentityFile adds up", () => {
    const c = resolveHost(blocks, "lyra", "/home/of", "of");
    expect(c).toMatchObject({ hostName: "192.168.1.50", user: "root", port: 2222, serverAliveInterval: 30 });
    expect(c.identityFiles).toEqual(["/home/of/.ssh/lyra_key", "/home/of/.ssh/id_ed25519"]);
  });
  it("jump, agent", () => {
    const c = resolveHost(blocks, "build", "/h");
    expect(c).toMatchObject({ hostName: "build.example.com", proxyJump: "lyra", forwardAgent: true, user: "of", port: 22 });
  });
  it("wildcards and negation", () => {
    expect(resolveHost(blocks, "pi4.lan")).toMatchObject({ user: "pi", forwardX11: true, hostName: "pi4.lan" });
    expect(resolveHost(blocks, "nas.lan")).toMatchObject({ user: "of", forwardX11: false });
    expect(hostMatches(["*.lan", "!nas.lan"], "NAS.lan")).toBe(false);
  });
  it("user@host:port given", () => {
    expect(resolveHost(blocks, "admin@10.0.0.7:2200")).toMatchObject({ hostName: "10.0.0.7", user: "admin", port: 2200 });
    expect(resolveHost(blocks, "admin@lyra")).toMatchObject({ hostName: "192.168.1.50", user: "admin", port: 2222 });
  });
  it("ProxyCommand tokens", () => {
    const b = parseSshConfig("Host p\n  HostName 10.1.1.1\n  Port 2200\n  User u\n  ProxyCommand nc -X 5 %h %p # as %r");
    expect(resolveHost(b, "p").proxyCommand).toBe("nc -X 5 10.1.1.1 2200 # as u");
  });
  it("no name that a program would read as an option", () => {
    const b = parseSshConfig("Host *\n  ProxyCommand ssh -W %h:%p jump");
    expect(() => resolveHost(b, "-oProxyCommand=x")).toThrow(/host name/);
    expect(() => resolveHost(b, "-lroot@host")).toThrow(/user name/);
    expect(resolveHost(b, "my-host.lan").proxyCommand).toBe("ssh -W my-host.lan:22 jump");
    expect(() => putHost("", { alias: "-x", hostName: "h" })).toThrow(/the name/);
    expect(() => putHost("", { alias: "a", hostName: "-oProxyCommand=x" })).toThrow(/the host/);
    expect(() => putHost("", { alias: "a", hostName: "h", user: "-l" })).toThrow(/the user/);
    for (const proxyJump of ["-J", "a,-b", "u@-h"]) expect(() => putHost("", { alias: "a", hostName: "h", proxyJump }), proxyJump).toThrow(/the jump host/);
    expect(putHost("", { alias: "a-b", hostName: "h-1.lan", user: "u-1", proxyJump: "u@j-1:22,k" })).toContain("ProxyJump u@j-1:22,k");
  });
  it("skips Match", () => {
    expect(resolveHost(blocks, "foo").user).toBe("of");
  });
  it("follows Include", () => {
    const b = parseSshConfig("Include conf.d/*\nHost x\n  User a", (p) => (p === "conf.d/*" ? ["Host inc\n  HostName 1.2.3.4"] : []));
    expect(configuredHosts(b)).toEqual(["inc", "x"]);
    expect(resolveHost(b, "inc").hostName).toBe("1.2.3.4");
    const c = parseSshConfig("Host y\n  Include extra\n  User after", () => ["Host other\n  User o"]);
    expect(resolveHost(c, "y").user).toBe("after");
    expect(resolveHost(c, "other").user).toBe("o");
  });
});

describe("the hosts SELforge writes into the SSH config", () => {
  const USER = "# mine\nHost *\n    ServerAliveInterval 30\n\nHost hal\n    HostName 10.0.0.5\n";
  it("adds a block at the end, reads it back, the rest as it was", () => {
    const t = putHost(USER, { alias: "bench", hostName: "192.168.1.20", user: "of", port: 2222, identityFile: "~/.ssh/id bench", proxyJump: "hal", forwardX11: true });
    expect(t).toBe(
      USER +
        "\n" +
        [SELFORGE_MARK, "Host bench", "    HostName 192.168.1.20", "    User of", "    Port 2222", '    IdentityFile "~/.ssh/id bench"', "    IdentitiesOnly yes", "    ProxyJump hal", "    ForwardX11 yes", ""].join("\n"),
    );
    expect(ownBlocks(t).map((b) => b.entry)).toEqual([
      { alias: "bench", hostName: "192.168.1.20", user: "of", port: 2222, identityFile: "~/.ssh/id bench", proxyJump: "hal", forwardX11: true },
    ]);
    expect(resolveHost(parseSshConfig(t), "bench").port).toBe(2222);
    expect(configuredHosts(parseSshConfig(t))).toEqual(["hal", "bench"]);
  });

  it("changes and renames its own block in place, CRLF kept; the user's hosts not", () => {
    const crlf = putHost(USER, { alias: "a", hostName: "h1" }).replace(/\n/g, "\r\n") + "Host z\r\n    HostName q\r\n";
    const t = putHost(crlf, { alias: "b", hostName: "h2", port: 22 }, "a");
    expect(t).toBe(USER.replace(/\n/g, "\r\n") + `\r\n${SELFORGE_MARK}\r\nHost b\r\n    HostName h2\r\nHost z\r\n    HostName q\r\n`);
    expect(() => putHost(t, { alias: "hal", hostName: "x" })).toThrow(/already a host/);
    expect(() => putHost(t, { alias: "x", hostName: "x" }, "hal")).toThrow(/not a host SELforge wrote/);
    expect(() => putHost(t, { alias: "b", hostName: "x" })).toThrow(/already a host/);
    expect(() => putHost(t, { alias: "has space", hostName: "x" })).toThrow(/the name/);
    expect(() => putHost(t, { alias: "c", hostName: "x", port: 70000 })).toThrow(/port/);
  });

  it("removes its own block and the blank line it left", () => {
    const one = putHost(USER, { alias: "a", hostName: "h1" });
    const two = putHost(one, { alias: "b", hostName: "h2" });
    expect(dropHost(two, "b")).toBe(one);
    expect(dropHost(dropHost(two, "b"), "a")).toBe(USER);
    expect(dropHost(putHost("", { alias: "a", hostName: "h" }), "a")).toBe("");
    expect(() => dropHost(USER, "hal")).toThrow(/not a host SELforge wrote/);
  });
});

describe("names that would reach a shell through ProxyCommand", () => {
  const blocks = parseSshConfig("Host *\n  ProxyCommand nc %h %p\n");
  it("are refused", () => {
    for (const bad of ["a;touch /tmp/x", "$(id)", "a b", "x`id`", "u;id@host", "host|cat"]) expect(() => resolveHost(blocks, bad), bad).toThrow();
  });
  it("the usual ones pass", () => {
    for (const ok of ["host", "my-host.example.com", "user@host:2222", "10.0.0.1", "u.name@h"]) expect(() => resolveHost(blocks, ok), ok).not.toThrow();
    expect(resolveHost(blocks, "h").proxyCommand).toBe("nc h 22");
  });
});
