use super::*;

// Shapes copied from real browser output for a single data channel, with
// addresses and secrets replaced.
const CHROME_OFFER: &str = "v=0\r\n\
o=- 4611731400430051336 2 IN IP4 127.0.0.1\r\n\
s=-\r\n\
t=0 0\r\n\
a=group:BUNDLE 0\r\n\
a=extmap-allow-mixed\r\n\
a=msid-semantic: WMS\r\n\
m=application 51722 UDP/DTLS/SCTP webrtc-datachannel\r\n\
c=IN IP4 203.0.113.7\r\n\
a=candidate:2453386932 1 udp 2113937151 0c1f8e3a-5b7d-4f2e-9a61-3c2b1d4e5f60.local 51722 typ host generation 0 network-cost 999\r\n\
a=candidate:842163049 1 udp 1677729535 203.0.113.7 51722 typ srflx raddr 0.0.0.0 rport 0 generation 0 network-cost 999\r\n\
a=candidate:842163050 1 tcp 1518280447 192.168.1.20 9 typ host tcptype active generation 0\r\n\
a=candidate:111 1 udp 1677729535 2001:db8::1 40000 typ srflx raddr :: rport 0 generation 0\r\n\
a=ice-ufrag:Qx3b\r\n\
a=ice-pwd:3fGkL9mXq2Zr8vNpT1yW5cHd\r\n\
a=ice-options:trickle\r\n\
a=fingerprint:sha-256 5A:1B:2C:3D:4E:5F:60:71:82:93:A4:B5:C6:D7:E8:F9:0A:1B:2C:3D:4E:5F:60:71:82:93:A4:B5:C6:D7:E8:F9\r\n\
a=setup:actpass\r\n\
a=mid:0\r\n\
a=sctp-port:5000\r\n\
a=max-message-size:262144\r\n";

const FIREFOX_ANSWER: &str = "v=0\r\n\
o=mozilla...THIS_IS_SDPARTA-99.0 1234567890 0 IN IP4 0.0.0.0\r\n\
s=-\r\n\
t=0 0\r\n\
a=fingerprint:sha-256 AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99\r\n\
a=group:BUNDLE 0\r\n\
a=ice-options:trickle\r\n\
a=msid-semantic:WMS *\r\n\
m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n\
c=IN IP4 0.0.0.0\r\n\
a=candidate:0 1 UDP 2122252543 9a8b7c6d-1e2f-4a3b-8c9d-0e1f2a3b4c5d.local 60000 typ host\r\n\
a=candidate:1 1 UDP 1686052863 198.51.100.4 60000 typ srflx raddr 0.0.0.0 rport 0\r\n\
a=sendrecv\r\n\
a=end-of-candidates\r\n\
a=ice-pwd:0123456789abcdef0123456789abcdef\r\n\
a=ice-ufrag:a1b2c3d4\r\n\
a=mid:0\r\n\
a=setup:active\r\n\
a=sctp-port:5000\r\n\
a=max-message-size:1073741823\r\n";

fn hs(kind: Kind, sdp: &str) -> Handshake {
    Handshake { kind, session_id: 0xdeadbeef, created: 1_765_300_000, sdp: sdp.into(), full: false }
}

#[test]
fn compact_round_trip_keeps_the_fields_that_matter() {
    for (kind, sdp) in [(Kind::Request, CHROME_OFFER), (Kind::Reply, FIREFOX_ANSWER)] {
        let code = encode(&hs(kind, sdp), true).unwrap();
        let back = decode(&code).unwrap();
        assert_eq!(back.kind, kind);
        assert_eq!(back.session_id, 0xdeadbeef);
        assert_eq!(back.created, 1_765_300_000);
        assert!(!back.full);
        // Everything the parser extracts survives exactly.
        assert_eq!(parse_sdp(&back.sdp).unwrap(), parse_sdp(sdp).unwrap());
        // And re-encoding the rebuilt SDP gives the same code.
        assert_eq!(encode(&hs(kind, &back.sdp), true).unwrap(), code);
    }
}

#[test]
fn compact_codes_are_short() {
    let code = encode(&hs(Kind::Request, CHROME_OFFER), true).unwrap();
    assert!(code.len() < 200, "code is {} chars: {code}", code.len());
}

#[test]
fn drops_tcp_and_keeps_udp_candidates() {
    let c = parse_sdp(CHROME_OFFER).unwrap();
    assert_eq!(c.candidates.len(), 3);
    assert!(matches!(c.candidates[0].addr, Addr::Mdns(_)));
    assert!(matches!(c.candidates[1].addr, Addr::V4([203, 0, 113, 7])));
    assert!(matches!(c.candidates[2].addr, Addr::V6(_)));
}

#[test]
fn rebuilt_sdp_has_the_required_lines() {
    let back = decode(&encode(&hs(Kind::Reply, FIREFOX_ANSWER), true).unwrap()).unwrap();
    for needle in [
        "a=setup:active",
        "a=mid:0",
        "a=ice-ufrag:a1b2c3d4",
        "a=fingerprint:sha-256 AA:BB:CC",
        "9a8b7c6d-1e2f-4a3b-8c9d-0e1f2a3b4c5d.local 60000 typ host",
        "198.51.100.4 60000 typ srflx raddr 0.0.0.0 rport 0",
        "m=application 9 UDP/DTLS/SCTP webrtc-datachannel",
    ] {
        assert!(back.sdp.contains(needle), "missing {needle} in\n{}", back.sdp);
    }
}

#[test]
fn full_mode_round_trips_the_whole_sdp() {
    let code = encode(&hs(Kind::Request, CHROME_OFFER), false).unwrap();
    let back = decode(&code).unwrap();
    assert!(back.full);
    assert_eq!(back.sdp, CHROME_OFFER);
}

#[test]
fn decode_accepts_links_and_whitespace() {
    let code = encode(&hs(Kind::Request, CHROME_OFFER), true).unwrap();
    let (a, b) = code.split_at(40);
    let link = format!("https://example.github.io/rumikube/#c={a}\n  {b} ");
    assert_eq!(decode(&link).unwrap().session_id, 0xdeadbeef);
}

#[test]
fn rejects_unsupported_sdp_in_compact_mode() {
    let sha1 = CHROME_OFFER.replace("sha-256", "sha-1");
    assert!(encode(&hs(Kind::Request, &sha1), true).is_err());
    let audio = CHROME_OFFER.replace("m=application 51722 UDP/DTLS/SCTP webrtc-datachannel", "m=audio 9 UDP/TLS/RTP/SAVPF 111");
    assert!(encode(&hs(Kind::Request, &audio), true).is_err());
}

#[test]
fn rejects_garbage_without_panicking() {
    for bad in ["", "!!!", "AAAA", "EQAAAAAAAAAAAA", "c=", "ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ"] {
        assert!(decode(bad).is_err(), "accepted {bad:?}");
    }
    // Every truncation of a valid code fails cleanly.
    let code = encode(&hs(Kind::Request, CHROME_OFFER), true).unwrap();
    let bytes = B64.decode(&code).unwrap();
    for n in 0..bytes.len() {
        assert!(decode(&B64.encode(&bytes[..n])).is_err());
    }
}
