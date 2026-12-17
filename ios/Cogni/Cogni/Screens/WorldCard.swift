import SwiftUI

// "You and your country", last on My brain › Overview, ported from the site
// (src/app/world.js + globe.js): the kled dotted globe rising out of the card
// with your country labelled, then four facts — you, your country's average,
// your place against it, and everyone measured on Cogni.
//
// Same honesty rules as the site: only Cogni's own results, a country average
// only once 20 people have measured there (the database enforces it). The app
// has no accounts yet, so it only reads the averages (country_score_stats,
// granted to anon) and never uploads a score. The country is guessed from the
// phone's region and can be changed or left out.
struct WorldCard: View {
    var iq: Int?
    var onTakeTest: () -> Void

    @AppStorage("cogni-country") private var saved = ""
    @State private var stats: [String: CountryStat]?

    init(iq: Int?, onTakeTest: @escaping () -> Void = {}) {
        self.iq = iq
        self.onTakeTest = onTakeTest
    }

    private static let minPeople = 20

    private var country: String? {
        if saved == "none" { return nil }
        if !saved.isEmpty, GeoData.shared.pins[saved] != nil { return saved }
        if let region = Locale.current.region?.identifier, GeoData.shared.pins[region] != nil { return region }
        return nil
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Eyebrow("Around the world")
                    Text("You and your country").font(.labHeading)
                }
                Spacer()
                countryMenu
            }
            .padding([.horizontal, .top], 16)

            DottedGlobe(country: country, pins: otherPins)
                .frame(height: 200)
                .padding(.top, 4)

            Divider()
            Grid(horizontalSpacing: 0, verticalSpacing: 0) {
                GridRow {
                    youStat
                    countryStat
                }
                Divider().gridCellColumns(2)
                GridRow {
                    placeStat
                    worldStat
                }
            }
            .background(Color.cogniRaised.opacity(0.5))
        }
        .background(.card, in: .rect(cornerRadius: 16, style: .continuous))
        .clipShape(.rect(cornerRadius: 16, style: .continuous))
        .task { stats = await CountryStats.load() }
    }

    // MARK: Country picker

    private var countryMenu: some View {
        Menu {
            Picker("Your country", selection: Binding(get: { country ?? "none" }, set: { saved = $0 })) {
                Text("Leave me out").tag("none")
                ForEach(GeoData.shared.sortedCodes, id: \.self) { code in
                    Text("\(GeoData.flag(code)) \(GeoData.name(code))").tag(code)
                }
            }
        } label: {
            HStack(spacing: 4) {
                Text(country.map { "\(GeoData.flag($0)) \(GeoData.name($0))" } ?? "Leave me out")
                    .lineLimit(1)
                Image(systemName: "chevron.up.chevron.down").font(.caption2)
            }
            .font(.footnote.weight(.medium))
            .foregroundStyle(.ink)
            .padding(.horizontal, 10)
            .frame(height: 30)
            .background(.raised, in: .rect(cornerRadius: 8, style: .continuous))
        }
        .accessibilityLabel("Your country")
    }

    // MARK: The four facts

    private var here: CountryStat? { country.flatMap { stats?[$0] } }

    private var youStat: some View {
        Group {
            if let iq {
                WorldStat(symbol: "person", title: "IQ \(iq)", detail: Text("Your latest sitting"))
            } else {
                WorldStat(symbol: "person", title: "Not measured", detail: Text("Take the test"), action: onTakeTest)
            }
        }
    }

    private var countryStat: some View {
        let name = country.map(GeoData.name) ?? ""
        return Group {
            if country == nil {
                WorldStat(symbol: "flag", title: saved == "none" ? "Left out" : "No country", detail: Text("Pick a country above to compare"))
            } else if stats == nil {
                WorldStat(symbol: "flag", title: "…", detail: Text("Cogni users in \(name)"))
            } else if let average = here?.average {
                WorldStat(symbol: "flag", title: "\(name) \(Int(average.rounded()))", detail: Text("Average of \(here?.people ?? 0) people"))
            } else {
                WorldStat(symbol: "flag", title: "\(here?.people ?? 0) of \(Self.minPeople)", detail: Text("People needed for the \(name) average"))
            }
        }
    }

    private var placeStat: some View {
        let name = country.map(GeoData.name) ?? ""
        return Group {
            if let iq, let average = here?.average {
                let diff = Int((Double(iq) - average).rounded())
                WorldStat(symbol: "chart.bar", title: "\(diff >= 0 ? "+" : "−")\(abs(diff)) points", detail: Text("Against the \(name) average"))
            } else {
                WorldStat(symbol: "chart.bar", title: "Not yet",
                          detail: Text(country == nil ? "Pick a country to see your place" : "Shows once \(name) has \(Self.minPeople) people"))
            }
        }
    }

    private var worldStat: some View {
        let everyone = stats?["ALL"]
        let countries = stats?.keys.filter { $0 != "ALL" }.count ?? 0
        return Group {
            if stats == nil {
                WorldStat(symbol: "globe", title: "…", detail: Text("Measured on Cogni"))
            } else if let people = everyone?.people, people > 0 {
                WorldStat(symbol: "globe", title: "\(people.formatted()) \(people == 1 ? "person" : "people")",
                          detail: Text("Measured in \(countries) \(countries == 1 ? "country" : "countries")"))
            } else {
                WorldStat(symbol: "globe", title: "No one yet", detail: Text("Be the first to measure"))
            }
        }
    }

    // Other countries with anyone measured get a lit pin, like the site.
    private var otherPins: [String] {
        (stats ?? [:]).filter { $0.key != "ALL" && $0.key != country && $0.value.people > 0 }.map(\.key)
    }
}

private struct WorldStat: View {
    let symbol: String
    let title: String
    let detail: Text
    var action: (() -> Void)?

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: symbol)
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(.ink)
                .frame(width: 30, height: 30)
                .background(.raised, in: .rect(cornerRadius: 8, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.subheadline.weight(.medium))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                if let action {
                    Button(action: action) { detail.underline() }
                        .buttonStyle(.plain)
                        .font(.caption)
                        .foregroundStyle(.ink)
                } else {
                    detail
                        .font(.caption)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - The globe

private struct DottedGlobe: View {
    let country: String?
    let pins: [String]
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var start = Date.now

    private static let speed = 3.0 * .pi / 180   // radians a second, the site's pace

    var body: some View {
        let geo = GeoData.shared
        let home = country.flatMap { geo.pins[$0] } ?? GeoPoint(lat: 30, lon: 10)
        // Your country starts a little right of centre and drifts across; the
        // view tips so it sits about a third of the way up the frame.
        let tilt = max(-30, min(20, home.lat - 28)) * .pi / 180
        let rotation0 = -home.lon * .pi / 180 + 24 * .pi / 180
        let lit = geo.halo(around: ([country].compactMap { $0 } + pins).compactMap { geo.pins[$0] })
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: reduceMotion)) { timeline in
            let rotation = rotation0 - (reduceMotion ? 0 : timeline.date.timeIntervalSince(start) * Self.speed)
            Canvas { context, size in
                let projector = Projector(size: size, tilt: tilt, rotation: rotation)
                draw(in: &context, projector: projector, lit: lit, home: country.flatMap { geo.pins[$0] })
            }
        }
        .accessibilityElement()
        .accessibilityLabel(country.map { "Globe showing \(GeoData.name($0))" } ?? "Globe")
    }

    private func draw(in context: inout GraphicsContext, projector p: Projector, lit: Set<Int>, home: GeoPoint?) {
        let geo = GeoData.shared
        // The sphere: the page colour with a hairline rim.
        let sphere = Path(ellipseIn: CGRect(x: p.cx - p.radius, y: p.cy - p.radius, width: p.radius * 2, height: p.radius * 2))
        context.fill(sphere, with: .color(.screen))
        context.stroke(sphere, with: .color(.ink.opacity(0.08)), lineWidth: 1)

        let levels = 10
        var buckets = Array(repeating: Path(), count: levels)
        let r = max(0.8, p.radius / 260)
        for (i, dot) in geo.dots.enumerated() {
            let s = p.project(dot)
            if s.depth <= 0.02 || s.y > p.height + 2 { continue }
            let base = lit.contains(i) ? 0.5 : dot.land ? 0.2 : 0.045
            let alpha = base * (0.3 + 0.7 * s.depth)
            let level = min(levels - 1, Int(alpha / 0.5 * Double(levels)))
            buckets[level].addEllipse(in: CGRect(x: s.x - r, y: s.y - r, width: r * 2, height: r * 2))
        }
        for (level, path) in buckets.enumerated() where !path.isEmpty {
            context.fill(path, with: .color(.ink.opacity((Double(level) + 0.5) / Double(levels) * 0.5)))
        }

        // Pins: a light dot in a thin ring.
        for code in pins + [country].compactMap({ $0 }) {
            guard let pin = geo.pins[code] else { continue }
            let s = p.project(pin.dot)
            guard s.depth > 0.12, s.y < p.height - 4 else { continue }
            var pinContext = context
            pinContext.opacity = min(1, (s.depth - 0.12) * 4)
            pinContext.stroke(Path(ellipseIn: CGRect(x: s.x - 9, y: s.y - 9, width: 18, height: 18)), with: .color(.ink.opacity(0.22)), lineWidth: 1)
            pinContext.fill(Path(ellipseIn: CGRect(x: s.x - 2.4, y: s.y - 2.4, width: 4.8, height: 4.8)), with: .color(.cogniInkStrong))
        }

        // Your country's label: the site's light pill (flag, name, divider,
        // "You") hanging off a cursor whose tip is on the place.
        if let home, let country {
            let s = p.project(home.dot)
            guard s.depth > 0.3, s.y < p.height - 40 else { return }
            let label = context.resolve(
                Text("\(GeoData.flag(country))  \(GeoData.name(country))  \(Text("You").foregroundStyle(Color(white: 0.43)))")
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(Color(white: 0.13))
            )
            let size = label.measure(in: CGSize(width: 260, height: 40))
            let pill = CGRect(x: s.x + 11, y: s.y + 13, width: size.width + 16, height: size.height + 8)
            var labelContext = context
            labelContext.opacity = min(1, (s.depth - 0.3) * 4)
            labelContext.addFilter(.shadow(color: .black.opacity(0.18), radius: 6, y: 2))
            labelContext.fill(Path(roundedRect: pill, cornerRadius: 8, style: .continuous), with: .color(Color(red: 0.863, green: 0.871, blue: 0.894)))
            labelContext.draw(label, at: CGPoint(x: pill.minX + 8, y: pill.midY), anchor: .leading)
            var cursor = Path()
            cursor.move(to: CGPoint(x: s.x + 0.2, y: s.y + 0.2))
            cursor.addLine(to: CGPoint(x: s.x + 11.6, y: s.y + 4.9))
            cursor.addLine(to: CGPoint(x: s.x + 6.5, y: s.y + 6.5))
            cursor.addLine(to: CGPoint(x: s.x + 4.9, y: s.y + 11.6))
            cursor.closeSubpath()
            labelContext.fill(cursor, with: .color(.white))
        }
    }
}

// Orthographic projection with the sphere's centre on the bottom edge, so the
// frame shows its top half, the way kled's rises out of its card.
private struct Projector {
    let width: Double, height: Double, radius: Double, cx: Double, cy: Double
    let sinTilt: Double, cosTilt: Double, sinRot: Double, cosRot: Double

    init(size: CGSize, tilt: Double, rotation: Double) {
        width = size.width
        height = size.height
        // Wider than the site's 0.36: a phone card is narrow, so the globe
        // takes most of it.
        radius = min(width * 0.47, height * 0.98)
        cx = width / 2
        cy = height + radius * 0.02
        sinTilt = sin(tilt); cosTilt = cos(tilt)
        sinRot = sin(rotation); cosRot = cos(rotation)
    }

    func project(_ d: GeoDot) -> (x: Double, y: Double, depth: Double) {
        let sinDl = d.sinLon * cosRot + d.cosLon * sinRot
        let cosDl = d.cosLon * cosRot - d.sinLon * sinRot
        let depth = sinTilt * d.sinLat + cosTilt * d.cosLat * cosDl
        let x = cx + radius * d.cosLat * sinDl
        let y = cy - radius * (cosTilt * d.sinLat - sinTilt * d.cosLat * cosDl)
        return (x, y, depth)
    }
}

// MARK: - Data

struct GeoPoint {
    let lat: Double, lon: Double
    var dot: GeoDot { GeoDot(lat: lat, lon: lon, land: true) }
}

struct GeoDot {
    let lat: Double, lon: Double, land: Bool
    let sinLat: Double, cosLat: Double, sinLon: Double, cosLon: Double

    init(lat: Double, lon: Double, land: Bool) {
        self.lat = lat; self.lon = lon; self.land = land
        sinLat = sin(lat * .pi / 180); cosLat = cos(lat * .pi / 180)
        sinLon = sin(lon * .pi / 180); cosLon = cos(lon * .pi / 180)
    }
}

// The site's land mask and country pins (scripts/export-geo.mjs writes
// Resources/geo.json from src/app/geo-data.js): rows of latitude every
// `step` degrees, one bit per dot, land = 1.
final class GeoData {
    static let shared = GeoData()

    let dots: [GeoDot]
    let pins: [String: GeoPoint]
    let sortedCodes: [String]

    private init() {
        struct File: Decodable { let step: Double; let latMax: Double; let landBits: String; let pins: [String: [Double]] }
        guard let url = Bundle.main.url(forResource: "geo", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let file = try? JSONDecoder().decode(File.self, from: data),
              let bits = Data(base64Encoded: file.landBits) else {
            dots = []; pins = [:]; sortedCodes = []
            return
        }
        let bytes = [UInt8](bits)
        var list: [GeoDot] = []
        var index = 0
        var lat = -file.latMax + file.step / 2
        while lat < file.latMax {
            let count = max(1, Int((360 * cos(lat * .pi / 180) / file.step).rounded()))
            for i in 0..<count {
                let lon = -180 + (Double(i) + 0.5) * 360 / Double(count)
                let byte = index >> 3 < bytes.count ? bytes[index >> 3] : 0
                list.append(GeoDot(lat: lat, lon: lon, land: (byte >> UInt8(index & 7)) & 1 == 1))
                index += 1
            }
            lat += file.step
        }
        dots = list
        pins = file.pins.compactMapValues { $0.count == 2 ? GeoPoint(lat: $0[0], lon: $0[1]) : nil }
        sortedCodes = pins.keys.sorted { Self.name($0).localizedCompare(Self.name($1)) == .orderedAscending }
    }

    // Dots this close to a pin light up.
    func halo(around points: [GeoPoint], degrees: Double = 3.2) -> Set<Int> {
        var lit = Set<Int>()
        let limit = cos(degrees * .pi / 180)
        for point in points {
            let p = point.dot
            for (i, d) in dots.enumerated() where abs(d.lat - point.lat) < degrees {
                let c = p.sinLat * d.sinLat + p.cosLat * d.cosLat * (p.cosLon * d.cosLon + p.sinLon * d.sinLon)
                if c > limit { lit.insert(i) }
            }
        }
        return lit
    }

    static func name(_ code: String) -> String {
        Locale(identifier: "en").localizedString(forRegionCode: code) ?? code
    }

    // The flag emoji from the two regional indicator letters.
    static func flag(_ code: String) -> String {
        String(code.uppercased().unicodeScalars.compactMap { UnicodeScalar(127397 + $0.value) }.map(Character.init))
    }
}

struct CountryStat {
    let people: Int
    let average: Double?
}

// Reads the per-country counts and averages. Read-only: the function is
// granted to anon and returns no one's own row.
enum CountryStats {
    private struct Row: Decodable {
        let country: String
        let people: Int
        let average: Double?

        enum CodingKeys: CodingKey { case country, people, average }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            country = try c.decode(String.self, forKey: .country)
            people = try c.decode(Int.self, forKey: .people)
            // numeric can arrive as a number or a string.
            if let n = try? c.decodeIfPresent(Double.self, forKey: .average) { average = n }
            else if let s = try? c.decodeIfPresent(String.self, forKey: .average) { average = Double(s) }
            else { average = nil }
        }
    }

    static func load() async -> [String: CountryStat] {
        var request = URLRequest(url: SupabaseConfig.url.appending(path: "rest/v1/rpc/country_score_stats"))
        request.httpMethod = "POST"
        request.setValue(SupabaseConfig.anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(SupabaseConfig.anonKey)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = Data("{}".utf8)
        request.timeoutInterval = 10
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let rows = try? JSONDecoder().decode([Row].self, from: data) else { return [:] }
        return Dictionary(rows.map { ($0.country, CountryStat(people: $0.people, average: $0.average)) }, uniquingKeysWith: { a, _ in a })
    }
}
