import SwiftUI

// The report: the score and its interval, the six indices, the composites,
// the profile's shape, every subtest, and the honest note about the scale.
struct TestResultView: View {
    let report: SittingReport
    var onDone: (() -> Void)? = nil

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                hero
                indices
                if report.composites[.gai] != nil || report.composites[.cpi] != nil { composites }
                if let shape = Scoring.profileShape(report.indices) { profile(shape) }
                subtests
                note
                if let onDone {
                    Button("Done", action: onDone)
                        .buttonStyle(.cogniPill)
                        .frame(maxWidth: .infinity)
                        .padding(.top, 4)
                }
            }
            .padding(16)
        }
        .background(.screen)
    }

    private var hero: some View {
        let rarity = Scoring.rarity(percentile: report.percentile)
        let band = Scoring.band(score: report.score)
        return VStack(alignment: .leading, spacing: 10) {
            Eyebrow("\(report.batteryKind.name) · \(report.completedAt.shortDay) · \(report.minutes) min")
            HStack(alignment: .center, spacing: 14) {
                Text(verbatim: "\(report.score)")
                    .font(.labNumber)
                    .foregroundStyle(.ink)
                    .monospacedDigit()
                VStack(alignment: .leading, spacing: 3) {
                    Text(report.descriptor).font(.labHeading).foregroundStyle(.ink)
                    Text("\(percentileText(report.percentile)) percentile · \(rarity.top ? "top" : "bottom") 1 in \(rarity.oneIn)")
                        .font(.labSmall).foregroundStyle(.muted)
                }
            }
            HStack(spacing: 8) {
                Pill(band.label, filled: true)
                Text("95% range \(report.ciLow)–\(report.ciHigh)")
                    .font(.labSmall).foregroundStyle(.muted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cogniCard(padding: 20)
    }

    private var indices: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Six abilities").font(.labHeading).foregroundStyle(.ink)
                Spacer()
                Text("Index scores").font(.labSmall).foregroundStyle(.muted)
            }
            ForEach(Ability.allCases) { ability in
                let r = report.indices[ability]
                HStack(spacing: 12) {
                    Image(systemName: ability.symbol)
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.cogniAccent)
                        .frame(width: 26)
                    Gauge(value: Double(r?.score ?? 100), in: 55...145) {
                        HStack(spacing: 6) {
                            Text(ability.title)
                            if let r, let lo = r.ciLow, let hi = r.ciHigh {
                                Text(verbatim: "\(lo)–\(hi)").foregroundStyle(.faint)
                            }
                            if r?.partial == true { Text("partial").foregroundStyle(.faint) }
                        }
                    } currentValueLabel: {
                        Text(r.map { "\($0.score)" } ?? "—").monospacedDigit()
                    }
                    .gaugeStyle(.accessoryLinearCapacity)
                    .tint(Color.cogniAccent)
                }
            }
        }
        .cogniCard()
    }

    private var composites: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Composites").font(.labHeading).foregroundStyle(.ink)
            ForEach([Scoring.CompositeKey.gai, .cpi], id: \.self) { key in
                if let c = report.composites[key] {
                    HStack {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(c.key.name).font(.labBody).foregroundStyle(.ink)
                            Text("\(c.indices.map(\.short).joined(separator: " · ")) · 95% \(c.ciLow)–\(c.ciHigh)")
                                .font(.labSmall).foregroundStyle(.muted)
                        }
                        Spacer()
                        Text(verbatim: "\(c.score)").font(.labHeading).foregroundStyle(.ink).monospacedDigit()
                    }
                    .padding(.vertical, 4)
                }
            }
        }
        .cogniCard()
    }

    private func profile(_ shape: Scoring.Shape) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Profile").font(.labHeading).foregroundStyle(.ink)
            Text(profileSentence(shape))
                .font(.labBody)
                .foregroundStyle(.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cogniCard()
    }

    private func profileSentence(_ s: Scoring.Shape) -> String {
        let lead = "\(s.strongest.title) leads and \(s.weakest.title.lowercased()) trails, \(s.spread) points apart."
        switch s.kind {
        case "spiky": return "A spiky profile. \(lead) The single number is a poor summary; read the indices."
        case "uneven": return "An uneven profile. \(lead) The indices tell you more than the composite does."
        default: return "An even profile. \(lead) The composite summarises you well."
        }
    }

    private var subtests: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Subtests").font(.labHeading).foregroundStyle(.ink)
            ForEach(report.subtests, id: \.subtestId) { s in
                let spec = AssessmentBank.shared.subtests(for: report.batteryKind).first { $0.id == s.subtestId }
                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(spec?.name ?? s.subtestId).font(.labBody).foregroundStyle(.ink)
                        Text(subtestDetail(s, spec)).font(.labSmall).foregroundStyle(.muted)
                    }
                    Spacer()
                    Text(s.score.map { "\($0)" } ?? "—").font(.labBody).foregroundStyle(.ink).monospacedDigit()
                }
                .padding(.vertical, 3)
            }
        }
        .cogniCard()
    }

    private func subtestDetail(_ s: SubtestResult, _ spec: SubtestSpec?) -> String {
        if let d = s.detail, spec?.isSpan == true {
            let parts = ["forward", "backward", "sequencing"].compactMap { k in d[k].map { "\(k) \(Int($0))" } }
            return parts.isEmpty ? "No rounds completed" : parts.joined(separator: " · ")
        }
        if let d = s.detail, spec?.isSpeed == true {
            return "\(Int(d["correct"] ?? 0)) right · \(Int(d["incorrect"] ?? 0)) wrong · net \(Int(d["net"] ?? 0))"
        }
        if let q = spec?.questions { return "\(s.answered) of \(q) answered\(s.partial ? " · partial" : "")" }
        return "\(s.answered) answered"
    }

    private var note: some View {
        Text("Provisional scale. Item difficulties are author estimates and the memory and speed references are published-typical values, not a norming sample. The numbers are consistent sitting to sitting, which is what makes them useful for tracking change.")
            .font(.labSmall)
            .foregroundStyle(.muted)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 4)
    }

    private func percentileText(_ p: Double) -> String {
        let n = Int(p.rounded())
        let suffix: String
        switch n % 100 {
        case 11, 12, 13: suffix = "th"
        default:
            switch n % 10 { case 1: suffix = "st"; case 2: suffix = "nd"; case 3: suffix = "rd"; default: suffix = "th" }
        }
        return "\(n)\(suffix)"
    }
}
