import { describe, expect, it } from "vitest";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describeById, hexRow, LineSplitter, modemScript, parseHex, parsePorts, portOfProbe, serialScript } from "./serial";

const LIST = [
  "id\t/dev/ttyACM1\tusb-STMicroelectronics_STLINK-V3_001F00353432511330343838-if01",
  "id\t/dev/ttyACM0\tusb-1a86_USB_Single_Serial_5658007229-if00",
  "id\t/dev/ttyACM6\tusb-STMicroelectronics_STM32_STLink_066BFF495177514867231729-if01",
  "id\t/dev/ttyACM3\tusb-LOGIC_SUPPLY_INC_._ADP102_SERIAL_DIO-if00",
  "tty\t/dev/ttyACM0",
  "tty\t/dev/ttyACM1",
  "tty\t/dev/ttyACM10",
  "tty\t/dev/ttyUSB0",
  "tty\t/dev/cu.usbmodem1103",
  "",
].join("\n");

describe("serial ports", () => {
  it("tells who is behind a port", () => {
    expect(describeById("usb-STMicroelectronics_STLINK-V3_002B002F4142500220353451-if04")).toEqual({
      label: "STMicroelectronics STLINK-V3",
      serial: "002B002F4142500220353451",
      iface: "04",
    });
    expect(describeById("usb-LOGIC_SUPPLY_INC_._ADP102_SERIAL_DIO-if00").serial).toBeUndefined();
  });

  it("lists by-id first, the rest by number", () => {
    const ports = parsePorts(LIST);
    expect(ports.map((p) => p.path)).toEqual(["/dev/cu.usbmodem1103", "/dev/ttyACM0", "/dev/ttyACM1", "/dev/ttyACM3", "/dev/ttyACM6", "/dev/ttyACM10", "/dev/ttyUSB0"]);
    expect(ports[1].label).toBe("1a86 USB Single Serial");
    expect(ports[5].label).toBe("ttyACM10");
    expect(ports[0].label).toBe("cu.usbmodem1103");
  });

  it("finds the port of the project's probe", () => {
    expect(portOfProbe(parsePorts(LIST), "066bff495177514867231729")?.path).toBe("/dev/ttyACM6");
    expect(portOfProbe(parsePorts(LIST), "")).toBeUndefined();
  });

  it("names the ports of macOS by the USB device above them", () => {
    const out = [
      "tty\t/dev/cu.usbmodem1103",
      "tty\t/dev/cu.usbserial-10",
      "usb\t+-o STLINK-V3@00100000  <class IOUSBHostDevice, id 0x1>",
      'usb\t    "USB Serial Number" = "002B002F4142500220353451"',
      'usb\t    "USB Product Name" = "STLINK-V3"',
      'usb\t    "USB Vendor Name" = "STMicroelectronics"',
      'usb\t      "IOCalloutDevice" = "/dev/cu.usbmodem1103"',
      "usb\t+-o USB Serial@00200000  <class IOUSBHostDevice, id 0x2>",
      'usb\t      "IOCalloutDevice" = "/dev/cu.usbserial-10"',
    ].join("\n");
    expect(parsePorts(out)).toEqual([
      { path: "/dev/cu.usbmodem1103", label: "STMicroelectronics STLINK-V3", serial: "002B002F4142500220353451" },
      { path: "/dev/cu.usbserial-10", label: "cu.usbserial-10" },
    ]);
  });

  it("sets what differs from 8N1 after raw", () => {
    expect(serialScript("/dev/x", { baud: 9600, bits: 7, parity: "odd", stop: 2, flow: "rtscts" })).toContain("-ixany cs7 cstopb parenb parodd crtscts <&3");
    expect(modemScript("/dev/x", "dtr", false)).toMatch(/TIOCMBIC.*TIOCM_DTR/);
  });

  it("quotes the port in the script", () => {
    expect(serialScript("/dev/tty'x", 115200)).toContain(`p='/dev/tty'\\''x'`);
    const sh = serialScript("/dev/ttyACM0", 115200);
    expect(sh).toContain("stty $f \"$p\" 115200 ");
    // macOS forgets the settings of a closed port: held open, set again on the open one
    expect(sh).toContain("exec 3<> \"$p\"");
    expect(sh).toContain("stty 115200 cs8 -cstopb -parenb raw -echo -echoe -echok -echoctl -echoke clocal -crtscts -ixon -ixoff -ixany <&3");
  });
});

describe("serial lines", () => {
  it("joins chunks, keeps UTF-8 split between them, drops escapes and \\r", () => {
    const s = new LineSplitter();
    const enc = new TextEncoder();
    const b = enc.encode("tick 1\r\nzażółć\n\x1b[32mok\x1b[0m\npart");
    expect(s.push(b.slice(0, 10), 1)).toEqual([{ t: 1, text: "tick 1" }]);
    expect(s.push(b.slice(10), 2)).toEqual([
      { t: 1, text: "zażółć" },
      { t: 2, text: "ok" },
    ]);
    expect(s.pending()).toEqual({ t: 2, text: "part" });
    expect(s.push(enc.encode("ial\n"), 3)).toEqual([{ t: 2, text: "partial" }]);
    expect(s.pending()).toBeNull();
  });

  it("keeps the colours when asked", () => {
    const s = new LineSplitter(true);
    expect(s.push(new TextEncoder().encode("\x1b[32mgone\rA \x1b[1;31mERR\x1b[0m\x1b[2K\x07\r\n"), 1)[0].text).toBe("A \x1b[1;31mERR\x1b[0m·");
  });

  it("keeps what follows the last \\r of a line (a progress)", () => {
    const s = new LineSplitter();
    expect(s.push(new TextEncoder().encode("10%\r50%\r100%\n"), 1)[0].text).toBe("100%");
  });

  it("dumps and parses hex", () => {
    const short = hexRow(Uint8Array.from([0x41, 0x00, 0xff]), 16);
    expect(short).toMatch(/^00000010  41 00 ff +A\.\.$/);
    // a short row as wide as a full one: the text column stays in place
    expect(short.length).toBe(hexRow(new Uint8Array(16), 0).length - 13);
    expect([...parseHex("01 0x02,ff")!]).toEqual([1, 2, 255]);
    expect(parseHex("abc")).toBeNull();
    expect(parseHex("zz")).toBeNull();
  });
});

// a pty for a port: its other side held by a small program, which echoes what it gets
const PTY = "import os,pty,sys,tty\nm,s=pty.openpty()\ntty.setraw(s)\nos.symlink(os.ttyname(s),sys.argv[1])\nprint('ready',flush=True)\nwhile True: os.write(m,os.read(m,999))";
const can = process.platform === "linux" && (() => {
  try {
    execFileSync("python3", ["-V"]);
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!can)("the script on a port", () => {
  const open = async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "view-shell-port-"));
    const port = path.join(dir, "port");
    const board = spawn("python3", ["-c", PTY, port], { stdio: ["pipe", "pipe", "ignore"] });
    await new Promise((r) => board.stdout.once("data", r));
    const p = spawn("/bin/sh", ["-c", serialScript(port, 115200)]);
    let out = "";
    p.stdout.on("data", (b) => (out += b));
    p.stdin.on("error", () => {});
    const end = new Promise<number | null>((r) => p.on("close", (c) => r(c)));
    p.stdin.write("hello\n");
    for (let i = 0; i < 100 && !out.includes("hello"); i++) await new Promise((r) => setTimeout(r, 20));
    expect(out).toContain("hello");
    const readers = () => execFileSync("ps", ["-eo", "ppid=,args="], { encoding: "utf8" }).split("\n").filter((l) => Number(l.trim().split(/\s+/)[0]) === p.pid);
    expect(readers().length).toBe(2);
    return { p, board, end, readers, done: () => (board.kill("SIGKILL"), p.kill(), rmSync(dir, { recursive: true, force: true })) };
  };
  it("ends with its input", async () => {
    const o = await open();
    o.p.stdin.end();
    expect(await o.end).toBe(0);
    expect(o.readers()).toEqual([]);
    o.done();
  });
  it("ends with the port, its input still open", async () => {
    const o = await open();
    o.board.kill("SIGKILL");
    const code = await Promise.race([new Promise((r) => o.p.on("exit", r)), new Promise((r) => setTimeout(() => r("hangs"), 3000))]);
    expect(code).toBe(0);
    o.done();
  });
});
