//! Packs a WebRTC data-channel offer or answer into a short, link-safe code.
//!
//! A browser's SDP for a single data channel is ~1 KB, but only a few fields
//! matter: the ICE username and password, the DTLS fingerprint, the DTLS role,
//! the media id and the gathered candidates. The compact format keeps just
//! those and rebuilds a minimal SDP on the other side. If a browser produces
//! something the compact format can't hold, the caller can fall back to the
//! full format, which deflates the whole SDP.
//!
//! Layout (then base64url without padding):
//!
//! ```text
//! byte 0      version (high nibble) | flags (bit 0: reply, bit 1: full SDP)
//! bytes 1..5  session id, u32 big-endian (links a reply to its request)
//! bytes 5..9  creation time, unix seconds, u32 big-endian
//! rest        compact fields, or deflated SDP
//! ```

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD as B64;
use std::fmt::Write as _;
use wasm_bindgen::prelude::*;

const VERSION: u8 = 1;
const FLAG_REPLY: u8 = 0b01;
const FLAG_FULL: u8 = 0b10;
const MAX_SDP: usize = 64 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// The first half: an SDP offer.
    Request,
    /// The second half: the SDP answer to a request.
    Reply,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Handshake {
    pub kind: Kind,
    pub session_id: u32,
    pub created: u32,
    pub sdp: String,
    /// True if the code carried the whole SDP rather than the compact fields.
    pub full: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Error(pub String);

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

fn err<T>(msg: impl Into<String>) -> Result<T, Error> {
    Err(Error(msg.into()))
}

// ---------------------------------------------------------------------------
// Compact fields

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Setup {
    ActPass = 0,
    Active = 1,
    Passive = 2,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum Addr {
    V4([u8; 4]),
    V6([u8; 16]),
    /// A browser's mDNS host name, `<uuid>.local`.
    Mdns([u8; 16]),
    Other(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct Candidate {
    typ: u8, // 0 host, 1 srflx, 2 prflx, 3 relay
    addr: Addr,
    port: u16,
}

const CAND_TYPES: [&str; 4] = ["host", "srflx", "prflx", "relay"];

#[derive(Debug, Clone, PartialEq, Eq)]
struct Compact {
    setup: Setup,
    mid: String,
    ufrag: String,
    pwd: String,
    fingerprint: [u8; 32],
    candidates: Vec<Candidate>,
}

fn parse_hex_fingerprint(s: &str) -> Result<[u8; 32], Error> {
    let mut out = [0u8; 32];
    let parts: Vec<&str> = s.split(':').collect();
    if parts.len() != 32 {
        return err("fingerprint is not 32 bytes");
    }
    for (i, p) in parts.iter().enumerate() {
        out[i] = u8::from_str_radix(p, 16).map_err(|_| Error("bad fingerprint hex".into()))?;
    }
    Ok(out)
}

fn parse_uuid(s: &str) -> Option<[u8; 16]> {
    let hex: String = s.chars().filter(|c| *c != '-').collect();
    if hex.len() != 32 || s.len() != 36 {
        return None;
    }
    let mut out = [0u8; 16];
    for i in 0..16 {
        out[i] = u8::from_str_radix(&hex[i * 2..i * 2 + 2], 16).ok()?;
    }
    // Only accept the canonical lowercase form, so it round-trips exactly.
    if format_uuid(&out) != s {
        return None;
    }
    Some(out)
}

fn format_uuid(b: &[u8; 16]) -> String {
    let mut s = String::with_capacity(36);
    for (i, byte) in b.iter().enumerate() {
        if matches!(i, 4 | 6 | 8 | 10) {
            s.push('-');
        }
        let _ = write!(s, "{byte:02x}");
    }
    s
}

fn parse_addr(s: &str) -> Addr {
    if let Ok(ip) = s.parse::<std::net::Ipv4Addr>() {
        return Addr::V4(ip.octets());
    }
    if let Ok(ip) = s.parse::<std::net::Ipv6Addr>() {
        return Addr::V6(ip.octets());
    }
    if let Some(host) = s.strip_suffix(".local") {
        if let Some(u) = parse_uuid(host) {
            return Addr::Mdns(u);
        }
    }
    Addr::Other(s.to_string())
}

fn format_addr(a: &Addr) -> String {
    match a {
        Addr::V4(b) => std::net::Ipv4Addr::from(*b).to_string(),
        Addr::V6(b) => std::net::Ipv6Addr::from(*b).to_string(),
        Addr::Mdns(b) => format!("{}.local", format_uuid(b)),
        Addr::Other(s) => s.clone(),
    }
}

/// `candidate:<foundation> <component> <proto> <priority> <addr> <port> typ <type> ...`
fn parse_candidate(line: &str) -> Option<Candidate> {
    let f: Vec<&str> = line.split_whitespace().collect();
    if f.len() < 8 || f[1] != "1" || !f[2].eq_ignore_ascii_case("udp") || f[6] != "typ" {
        return None; // Only RTP component 1 over UDP is useful for a data channel.
    }
    let port: u16 = f[5].parse().ok()?;
    let typ = CAND_TYPES.iter().position(|t| *t == f[7])? as u8;
    Some(Candidate { typ, addr: parse_addr(f[4]), port })
}

fn parse_sdp(sdp: &str) -> Result<Compact, Error> {
    let mut setup = None;
    let mut mid = None;
    let mut ufrag = None;
    let mut pwd = None;
    let mut fingerprint = None;
    let mut candidates = Vec::new();
    let mut media_lines = 0;

    for line in sdp.lines() {
        let line = line.trim_end();
        if line.starts_with("m=") {
            media_lines += 1;
            if !line.starts_with("m=application ") || !line.contains("webrtc-datachannel") {
                return err("only a single data-channel media section is supported");
            }
        } else if let Some(v) = line.strip_prefix("a=setup:") {
            setup = Some(match v {
                "actpass" => Setup::ActPass,
                "active" => Setup::Active,
                "passive" => Setup::Passive,
                _ => return err(format!("unknown setup role {v}")),
            });
        } else if let Some(v) = line.strip_prefix("a=mid:") {
            mid = Some(v.to_string());
        } else if let Some(v) = line.strip_prefix("a=ice-ufrag:") {
            ufrag = Some(v.to_string());
        } else if let Some(v) = line.strip_prefix("a=ice-pwd:") {
            pwd = Some(v.to_string());
        } else if let Some(v) = line.strip_prefix("a=fingerprint:") {
            let (alg, hex) = v.split_once(' ').ok_or(Error("bad fingerprint".into()))?;
            if !alg.eq_ignore_ascii_case("sha-256") {
                return err(format!("fingerprint algorithm {alg} not supported"));
            }
            fingerprint = Some(parse_hex_fingerprint(hex.trim())?);
        } else if let Some(v) = line.strip_prefix("a=candidate:") {
            if let Some(c) = parse_candidate(&format!("candidate:{v}")) {
                if !candidates.contains(&c) {
                    candidates.push(c);
                }
            }
        }
    }

    if media_lines != 1 {
        return err("expected exactly one media section");
    }
    let mid = mid.ok_or(Error("no a=mid".into()))?;
    let ufrag = ufrag.ok_or(Error("no a=ice-ufrag".into()))?;
    let pwd = pwd.ok_or(Error("no a=ice-pwd".into()))?;
    for s in [&mid, &ufrag, &pwd] {
        if s.len() > 255 {
            return err("field too long");
        }
    }
    candidates.truncate(255);
    Ok(Compact {
        setup: setup.ok_or(Error("no a=setup".into()))?,
        mid,
        ufrag,
        pwd,
        fingerprint: fingerprint.ok_or(Error("no a=fingerprint".into()))?,
        candidates,
    })
}

fn build_sdp(c: &Compact, session_id: u32) -> String {
    let setup = match c.setup {
        Setup::ActPass => "actpass",
        Setup::Active => "active",
        Setup::Passive => "passive",
    };
    let fp: Vec<String> = c.fingerprint.iter().map(|b| format!("{b:02X}")).collect();
    let mut s = String::new();
    let _ = write!(
        s,
        "v=0\r\n\
         o=- {session_id} 2 IN IP4 127.0.0.1\r\n\
         s=-\r\n\
         t=0 0\r\n\
         a=group:BUNDLE {mid}\r\n\
         a=msid-semantic: WMS\r\n\
         m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n\
         c=IN IP4 0.0.0.0\r\n",
        mid = c.mid
    );
    let n = c.candidates.len() as u32;
    for (i, cand) in c.candidates.iter().enumerate() {
        let type_pref: u32 = [126, 100, 110, 0][cand.typ as usize];
        let priority = (type_pref << 24) | ((65535 - (i as u32).min(65535)) << 8) | 255;
        let typ = CAND_TYPES[cand.typ as usize];
        let _ = write!(
            s,
            "a=candidate:{} 1 udp {priority} {} {} typ {typ}",
            i + 1,
            format_addr(&cand.addr),
            cand.port
        );
        if cand.typ != 0 {
            s.push_str(" raddr 0.0.0.0 rport 0");
        }
        s.push_str(" generation 0\r\n");
    }
    if n > 0 {
        s.push_str("a=end-of-candidates\r\n");
    }
    let _ = write!(
        s,
        "a=ice-ufrag:{}\r\n\
         a=ice-pwd:{}\r\n\
         a=ice-options:trickle\r\n\
         a=fingerprint:sha-256 {}\r\n\
         a=setup:{setup}\r\n\
         a=mid:{}\r\n\
         a=sctp-port:5000\r\n\
         a=max-message-size:262144\r\n",
        c.ufrag,
        c.pwd,
        fp.join(":"),
        c.mid
    );
    s
}

fn push_str8(out: &mut Vec<u8>, s: &str) {
    out.push(s.len() as u8);
    out.extend_from_slice(s.as_bytes());
}

fn write_compact(out: &mut Vec<u8>, c: &Compact) {
    out.push(c.setup as u8);
    push_str8(out, &c.mid);
    push_str8(out, &c.ufrag);
    push_str8(out, &c.pwd);
    out.extend_from_slice(&c.fingerprint);
    out.push(c.candidates.len() as u8);
    for cand in &c.candidates {
        let fam = match cand.addr {
            Addr::V4(_) => 0,
            Addr::V6(_) => 1,
            Addr::Mdns(_) => 2,
            Addr::Other(_) => 3,
        };
        out.push(cand.typ | (fam << 2));
        match &cand.addr {
            Addr::V4(b) => out.extend_from_slice(b),
            Addr::V6(b) | Addr::Mdns(b) => out.extend_from_slice(b),
            Addr::Other(s) => push_str8(out, &s[..s.len().min(255)]),
        }
        out.extend_from_slice(&cand.port.to_be_bytes());
    }
}

struct Reader<'a> {
    buf: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    fn take(&mut self, n: usize) -> Result<&'a [u8], Error> {
        if self.pos + n > self.buf.len() {
            return err("code is cut short");
        }
        let s = &self.buf[self.pos..self.pos + n];
        self.pos += n;
        Ok(s)
    }
    fn u8(&mut self) -> Result<u8, Error> {
        Ok(self.take(1)?[0])
    }
    fn u16(&mut self) -> Result<u16, Error> {
        let b = self.take(2)?;
        Ok(u16::from_be_bytes([b[0], b[1]]))
    }
    fn u32(&mut self) -> Result<u32, Error> {
        let b = self.take(4)?;
        Ok(u32::from_be_bytes([b[0], b[1], b[2], b[3]]))
    }
    fn arr<const N: usize>(&mut self) -> Result<[u8; N], Error> {
        Ok(self.take(N)?.try_into().unwrap())
    }
    fn str8(&mut self) -> Result<String, Error> {
        let n = self.u8()? as usize;
        String::from_utf8(self.take(n)?.to_vec()).map_err(|_| Error("bad text in code".into()))
    }
}

fn read_compact(r: &mut Reader) -> Result<Compact, Error> {
    let setup = match r.u8()? {
        0 => Setup::ActPass,
        1 => Setup::Active,
        2 => Setup::Passive,
        _ => return err("bad setup role"),
    };
    let mid = r.str8()?;
    let ufrag = r.str8()?;
    let pwd = r.str8()?;
    let fingerprint = r.arr::<32>()?;
    let n = r.u8()?;
    let mut candidates = Vec::with_capacity(n as usize);
    for _ in 0..n {
        let tag = r.u8()?;
        let typ = tag & 0b11;
        let addr = match (tag >> 2) & 0b11 {
            0 => Addr::V4(r.arr::<4>()?),
            1 => Addr::V6(r.arr::<16>()?),
            2 => Addr::Mdns(r.arr::<16>()?),
            _ => Addr::Other(r.str8()?),
        };
        let port = r.u16()?;
        candidates.push(Candidate { typ, addr, port });
    }
    Ok(Compact { setup, mid, ufrag, pwd, fingerprint, candidates })
}

// ---------------------------------------------------------------------------
// Public Rust API

/// Encode an SDP into a link code. With `compact`, keeps only the fields a
/// data channel needs; fails if the SDP doesn't fit that shape.
pub fn encode(h: &Handshake, compact: bool) -> Result<String, Error> {
    let mut flags = 0;
    if h.kind == Kind::Reply {
        flags |= FLAG_REPLY;
    }
    if !compact {
        flags |= FLAG_FULL;
    }
    let mut out = vec![(VERSION << 4) | flags];
    out.extend_from_slice(&h.session_id.to_be_bytes());
    out.extend_from_slice(&h.created.to_be_bytes());
    if compact {
        write_compact(&mut out, &parse_sdp(&h.sdp)?);
    } else {
        if h.sdp.len() > MAX_SDP {
            return err("SDP too large");
        }
        out.extend(miniz_oxide::deflate::compress_to_vec(h.sdp.as_bytes(), 10));
    }
    Ok(B64.encode(out))
}

/// Decode a link code. Accepts a bare code or anything ending in `c=<code>`.
pub fn decode(code: &str) -> Result<Handshake, Error> {
    let code = code.trim();
    let code = code.rsplit_once("c=").map_or(code, |(_, c)| c);
    let code: String = code.chars().filter(|c| !c.is_whitespace()).collect();
    let bytes = B64.decode(code.as_bytes()).map_err(|_| Error("not a valid code".into()))?;
    let mut r = Reader { buf: &bytes, pos: 0 };
    let head = r.u8()?;
    if head >> 4 != VERSION {
        return err(format!("code version {} not supported", head >> 4));
    }
    let kind = if head & FLAG_REPLY != 0 { Kind::Reply } else { Kind::Request };
    let full = head & FLAG_FULL != 0;
    let session_id = r.u32()?;
    let created = r.u32()?;
    let sdp = if full {
        let rest = &bytes[r.pos..];
        let raw = miniz_oxide::inflate::decompress_to_vec_with_limit(rest, MAX_SDP)
            .map_err(|_| Error("could not unpack SDP".into()))?;
        String::from_utf8(raw).map_err(|_| Error("bad SDP text".into()))?
    } else {
        let c = read_compact(&mut r)?;
        if r.pos != bytes.len() {
            return err("extra bytes after code");
        }
        build_sdp(&c, session_id)
    };
    Ok(Handshake { kind, session_id, created, sdp, full })
}

// ---------------------------------------------------------------------------
// WebAssembly bindings

#[wasm_bindgen]
pub struct Decoded {
    inner: Handshake,
}

#[wasm_bindgen]
impl Decoded {
    /// "request" or "reply".
    #[wasm_bindgen(getter)]
    pub fn kind(&self) -> String {
        match self.inner.kind {
            Kind::Request => "request".into(),
            Kind::Reply => "reply".into(),
        }
    }
    #[wasm_bindgen(getter, js_name = sessionId)]
    pub fn session_id(&self) -> u32 {
        self.inner.session_id
    }
    /// Unix seconds when the sender made this half.
    #[wasm_bindgen(getter)]
    pub fn created(&self) -> u32 {
        self.inner.created
    }
    #[wasm_bindgen(getter)]
    pub fn sdp(&self) -> String {
        self.inner.sdp.clone()
    }
    #[wasm_bindgen(getter)]
    pub fn full(&self) -> bool {
        self.inner.full
    }
}

/// `kind` is "request" or "reply".
#[wasm_bindgen(js_name = encodeHandshake)]
pub fn encode_js(kind: &str, session_id: u32, created: u32, sdp: &str, compact: bool) -> Result<String, JsError> {
    let kind = match kind {
        "request" => Kind::Request,
        "reply" => Kind::Reply,
        _ => return Err(JsError::new("kind must be request or reply")),
    };
    let h = Handshake { kind, session_id, created, sdp: sdp.to_string(), full: !compact };
    encode(&h, compact).map_err(|e| JsError::new(&e.0))
}

#[wasm_bindgen(js_name = decodeHandshake)]
pub fn decode_js(code: &str) -> Result<Decoded, JsError> {
    decode(code).map(|inner| Decoded { inner }).map_err(|e| JsError::new(&e.0))
}

#[cfg(test)]
mod tests;
