// Serial ports: those of a machine (Linux, macOS), the script that opens one (stty and cat:
// nothing to install, the same locally and over SSH), the lines and hex rows shown.

export interface SerialPortInfo {
  /** the device: /dev/ttyACM0 */
  path: string;
  /** what is behind it: "STMicroelectronics STLINK-V3", else the device's name */
  label: string;
  /** the USB serial number (an ST-LINK's: the probe of the project) */
  serial?: string;
  /** the interface of a composite device (-if02) */
  iface?: string;
}

/** the rates stty knows on Linux (macOS takes any) */
export const BAUDS = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 500000, 576000, 921600, 1000000, 1152000, 1500000, 2000000, 3000000, 4000000];

/**
 * the ports on that machine: /dev/serial/by-id (who is behind), then those without (Linux:
 * ttyACM, ttyUSB; macOS: cu.usbmodem of an ST-LINK, cu.usbserial of a USB-serial bridge; who
 * is behind those is what ioreg says of the USB device above each)
 */
export const LIST_PORTS_SH =
  "for f in /dev/serial/by-id/*; do [ -e \"$f\" ] && printf 'id\\t%s\\t%s\\n' \"$(readlink -f \"$f\")\" \"${f##*/}\"; done; " +
  "for f in /dev/ttyACM* /dev/ttyUSB* /dev/cu.usbmodem* /dev/cu.usbserial*; do [ -e \"$f\" ] && printf 'tty\\t%s\\n' \"$f\"; done; " +
  "[ \"$(uname)\" = Darwin ] && ioreg -r -l -w0 -c IOUSBHostDevice 2>/dev/null | grep -E 'class IOUSBHostDevice|\"USB (Vendor Name|Product Name|Serial Number)\"|\"IOCalloutDevice\"' | sed 's/^/usb\t/'; true";

/** usb-STMicroelectronics_STLINK-V3_002B002F4142500220353451-if01 */
export function describeById(name: string): { label: string; serial?: string; iface?: string } {
  const m = /^(?:usb|pci)-(.*?)(?:_([0-9A-Za-z]{6,}))?(?:-if(\d+))?(?:-port\d+)?$/.exec(name);
  if (!m) return { label: name };
  return { label: m[1].replace(/_/g, " ").replace(/\s+/g, " ").trim() || name, serial: m[2], iface: m[3] };
}

export function parsePorts(out: string): SerialPortInfo[] {
  const ports = new Map<string, SerialPortInfo>();
  // macOS: a device, its names in any order, then the ports under it
  let usb: Record<string, string> = {};
  for (const line of out.split("\n")) {
    const f = line.split(/\t/);
    if (f[0] === "usb") {
      const m = /"(USB Vendor Name|USB Product Name|USB Serial Number|IOCalloutDevice)" = "(.*)"/.exec(line);
      if (!m) usb = {};
      else if (m[1] !== "IOCalloutDevice") usb[m[1]] = m[2].trim();
      else if (ports.has(m[2]) && usb["USB Product Name"]) {
        const [vendor, product, serial] = [usb["USB Vendor Name"], usb["USB Product Name"], usb["USB Serial Number"]];
        ports.set(m[2], { path: m[2], label: vendor && !product.startsWith(vendor) ? `${vendor} ${product}` : product, ...(serial && { serial }) });
      }
      continue;
    }
    if (f[0] === "id" && f[1]?.startsWith("/dev/") && f[2]) ports.set(f[1], { path: f[1], ...describeById(f[2]) });
    else if (f[0] === "tty" && f[1]?.startsWith("/dev/") && !ports.has(f[1])) ports.set(f[1], { path: f[1], label: f[1].slice(5) });
  }
  const num = (p: string) => Number(/(\d+)$/.exec(p)?.[1] ?? 0);
  return [...ports.values()].sort((a, b) => a.path.replace(/\d+$/, "").localeCompare(b.path.replace(/\d+$/, "")) || num(a.path) - num(b.path));
}

/** the port of a probe (the virtual COM port of an ST-LINK has its serial number) */
export function portOfProbe(ports: SerialPortInfo[], serial: string): SerialPortInfo | undefined {
  if (!serial) return undefined;
  const s = serial.toUpperCase();
  return ports.find((p) => p.serial?.toUpperCase() === s);
}

export const validPort = (p: string) => /^\/dev\/[A-Za-z0-9._/:+-]+$/.test(p) && !p.includes("..");

const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export interface SerialSettings {
  baud: number;
  bits?: 7 | 8;
  parity?: "none" | "even" | "odd";
  stop?: 1 | 2;
  flow?: "none" | "rtscts" | "xonxoff";
}

/**
 * The port opened raw at that rate: what comes from it to the standard output, what goes to
 * the standard input to it. The end of the input (the tab closed) ends the script, and so does
 * the end of the port (the board unplugged, or reset with its USB). `ready`: a line "open" on the
 * standard error once the port is open.
 * Linux and macOS: stty names the device with -F there, -f here; macOS also forgets the
 * settings when the last program closes the port, so it is held open (fd 3) and set again.
 */
export function serialScript(port: string, as: number | SerialSettings, ready = false): string {
  const s = typeof as === "number" ? { baud: as } : as;
  // what differs from 8N1 after `raw`: on macOS raw sets 8 bits without parity
  const other = [s.bits === 7 && "cs7", s.stop === 2 && "cstopb", s.parity === "even" && "parenb -parodd", s.parity === "odd" && "parenb parodd", s.flow === "rtscts" && "crtscts", s.flow === "xonxoff" && "ixon ixoff"];
  const settings = [`${s.baud} cs8 -cstopb -parenb raw -echo -echoe -echok -echoctl -echoke clocal -crtscts -ixon -ixoff -ixany`, ...other.filter(Boolean)].join(" ");
  return [
    `p=${shq(port)}`,
    `case $(uname) in Darwin) f=-f ;; *) f=-F ;; esac`,
    `stty $f "$p" ${settings} || exit 1`,
    `exec 3<> "$p" || exit 1`,
    `stty ${settings} <&3 || exit 1`,
    ...(ready ? ["echo open >&2"] : []),
    // the input is kept as 4: a program in the background gets none of its own
    `exec 4<&0`,
    `cat <&3 & r=$!`,
    `{ cat <&4 >&3 2>/dev/null; kill $r 2>/dev/null; } >/dev/null 2>&1 & w=$!`,
    `trap 'kill $r $w 2>/dev/null' EXIT`,
    `trap 'exit 0' HUP TERM`,
    `wait $r 2>/dev/null`,
    `exit 0`,
  ].join("\n");
}

/** a control line of a port that is open (DTR, RTS: the reset or the boot of some boards); needs python3 there */
export function modemScript(port: string, line: "dtr" | "rts", on: boolean): string {
  const py = [
    "import fcntl,os,struct,sys,termios",
    "f=os.open(sys.argv[1],os.O_RDWR|os.O_NOCTTY|os.O_NONBLOCK)",
    `fcntl.ioctl(f,termios.${on ? "TIOCMBIS" : "TIOCMBIC"},struct.pack('i',termios.TIOCM_${line.toUpperCase()}))`,
  ].join(";");
  return `command -v python3 >/dev/null || { echo "python3 is needed for DTR and RTS" >&2; exit 1; }\nexec python3 -c ${shq(py)} ${shq(port)}`;
}

// eslint-disable-next-line no-control-regex
const COLOUR = /\x1b\[[0-9;:]*m/g;
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/g;

export interface SerialLine {
  /** when its first byte came (ms since the epoch) */
  t: number;
  text: string;
}

/** the bytes into lines of text: UTF-8 kept across chunks, terminal escapes and \r removed (`colours`: those of colours kept) */
export class LineSplitter {
  private dec = new TextDecoder("utf-8", { fatal: false });
  private part = "";
  private partT = 0;
  constructor(private readonly colours = false) {}

  /** the lines a chunk completed */
  push(bytes: Uint8Array, t: number): SerialLine[] {
    const s = this.dec.decode(bytes, { stream: true });
    if (!s) return [];
    if (!this.part) this.partT = t;
    const pieces = (this.part + s).split("\n");
    this.part = pieces.pop()!;
    const lines = pieces.map((text, i) => ({ t: i === 0 ? this.partT : t, text: this.clean(text) }));
    if (lines.length) this.partT = t;
    return lines;
  }

  /** the line still coming (no newline yet) */
  pending(): SerialLine | null {
    return this.part ? { t: this.partT, text: this.clean(this.part) } : null;
  }
  private clean(s: string): string {
    if (!this.colours) return clean(s);
    // each colour as one character of its own while the rest is cleaned
    const kept: string[] = [];
    const t = clean(s.replace(/\ue000/g, "").replace(COLOUR, (m) => (kept.push(m), "\ue000")));
    // those before a lone \r are gone with the text they were in
    kept.splice(0, kept.length - (t.match(/\ue000/g)?.length ?? 0));
    return t.replace(/\ue000/g, () => kept.shift()!);
  }
}

function clean(s: string): string {
  // a lone \r rewrites the line (a progress): what follows the last one
  const t = s.replace(ANSI, "").replace(/\r+$/, "");
  const cr = t.lastIndexOf("\r");
  // eslint-disable-next-line no-control-regex
  return (cr >= 0 ? t.slice(cr + 1) : t).replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "·");
}

/** one row of a hex dump: offset, 16 bytes, their text */
export function hexRow(bytes: Uint8Array, offset: number): string {
  let hex = "";
  let text = "";
  for (let i = 0; i < 16; i++) {
    if (i < bytes.length) {
      hex += bytes[i].toString(16).padStart(2, "0") + (i === 7 ? "  " : " ");
      text += bytes[i] >= 0x20 && bytes[i] < 0x7f ? String.fromCharCode(bytes[i]) : ".";
    } else hex += i === 7 ? "    " : "   ";
  }
  return `${offset.toString(16).padStart(8, "0")}  ${hex} ${text}`;
}

/** "01 02 ff", "0x01,0x02", "0102ff": the bytes; null when it is not hex */
export function parseHex(s: string): Uint8Array | null {
  const t = s.replace(/0x/gi, "").replace(/[\s,;:]+/g, "");
  if (!t || t.length % 2 || /[^0-9a-f]/i.test(t)) return null;
  return Uint8Array.from(t.match(/../g)!.map((h) => parseInt(h, 16)));
}

export const LINE_ENDINGS = { LF: "\n", CR: "\r", CRLF: "\r\n", none: "" } as const;
export type LineEnding = keyof typeof LINE_ENDINGS;
