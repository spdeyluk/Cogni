import SwiftUI

// Studies, pushed from Settings › About; the site's /studies page (renderStudies in
// src/app/main.js): the hero, the three featured papers, the library with its
// domain chips, the disclaimer. The papers come from Resources/studies.json,
// exported from the site by scripts/export-studies.mjs, so both list the same
// 79 entries. Nothing is fetched; "Read" opens the paper's DOI.
struct StudiesView: View {
    private let onTakeTest: () -> Void
    private let onExplore: () -> Void
    // nil = "All studies".
    @State private var domain: String?

    private let library = StudyLibrary.shared

    init(onTakeTest: @escaping () -> Void = {}, onExplore: @escaping () -> Void = {}) {
        self.onTakeTest = onTakeTest
        self.onExplore = onExplore
    }

    private var shown: [StudyPaper] {
        guard let domain else { return library.studies }
        return library.studies.filter { $0.domain == domain }
    }

    var body: some View {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                StudiesHero(onTakeTest: onTakeTest, onExplore: onExplore)
                VStack(spacing: 12) {
                    ForEach(library.highlights) { highlight in
                        StudyFeatureCard(highlight: highlight, domain: library.label(for: highlight.paper))
                    }
                }
                VStack(alignment: .leading, spacing: 14) {
                    libraryHeader.id("library")
                    LazyVStack(spacing: 12) {
                        ForEach(shown) { paper in
                            StudyCard(paper: paper, domain: library.label(for: paper))
                        }
                    }
                }
                .padding(.top, 8)
                Text("Independent, peer-reviewed studies of the paradigms Cogni's exercises and test draw on. None of them tested Cogni itself, and their results are not predictions of what Cogni will do for you. Cogni is not a medical device and does not diagnose, treat or prevent any condition.")
                    .font(.labSmall)
                    .foregroundStyle(.muted)
                    .padding(.horizontal, 4)
                    .padding(.top, 6)
            }
            .padding(.horizontal, 16)
            .padding(.top, 4)
            .padding(.bottom, 24)
        }
        // `-scroll library` opens at the filter chips (screenshots, docs/OPERATIONS.md).
        .task {
            if UserDefaults.standard.string(forKey: "scroll") == "library" {
                try? await Task.sleep(for: .milliseconds(300))
                proxy.scrollTo("library", anchor: .top)
            }
        }
        }
        .background(Color.cogniScreen)
        .navigationTitle("Studies")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var libraryHeader: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Explore the library")
                .font(.labTitle)
                .foregroundStyle(.ink)
                .padding(.horizontal, 4)
            // Wraps like the Exercises category chips: nothing behind a
            // sideways scroll.
            FlowLayout(spacing: 8, lineSpacing: 8) {
                StudyChip(title: "All studies", selected: domain == nil) { pick(nil) }
                ForEach(library.domains) { d in
                    StudyChip(title: d.label, selected: domain == d.id) { pick(d.id) }
                }
            }
            .padding(.horizontal, 4)
            Text(verbatim: "\(shown.count) \(shown.count == 1 ? "study" : "studies")")
                .font(.labSmall.weight(.medium))
                .kerning(0.26)
                .foregroundStyle(.faint)
                .contentTransition(.numericText())
                .padding(.horizontal, 4)
        }
    }

    private func pick(_ id: String?) {
        withAnimation(.snappy(duration: 0.25)) { domain = id }
    }
}

// MARK: - Hero

// The site's hero card: the line, the two actions, the intro copy.
private struct StudiesHero: View {
    var onTakeTest: () -> Void
    var onExplore: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("The research behind the lab.")
                .font(.labHero)
                .foregroundStyle(.ink)
                .padding(.bottom, 22)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 10) { actions(fill: false) }
                VStack(spacing: 10) { actions(fill: true) }
            }
            Text("Peer-reviewed work on working memory, fluid intelligence, attention, processing speed and the transfer of training. The paradigms Cogni's test and exercises draw on, with the evidence for and against them.")
                .font(.labBody)
                .foregroundStyle(.muted)
                .padding(.top, 26)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cogniCard(padding: 22)
    }

    @ViewBuilder
    private func actions(fill: Bool) -> some View {
        Button(action: onTakeTest) {
            Text("Take the test").frame(maxWidth: fill ? .infinity : nil)
        }
        .buttonStyle(.cogniPill)
        Button(action: onExplore) {
            Text("Explore exercises").frame(maxWidth: fill ? .infinity : nil)
        }
        .buttonStyle(.cogniQuiet)
    }
}

// MARK: - Featured

// One of the three papers the page leads with. The whole card opens the paper.
private struct StudyFeatureCard: View {
    let highlight: StudyHighlight
    let domain: String

    var body: some View {
        let paper = highlight.paper
        Group {
            if let url = paper.url {
                Link(destination: url) { content }
                    .buttonStyle(.plain)
            } else {
                content
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(verbatim: highlight.heading)
                .font(.labTitle)
                .foregroundStyle(.ink)
            Text(highlight.blurb)
                .font(.subheadline)
                .foregroundStyle(.muted)
                .multilineTextAlignment(.leading)
            StudyTags(domain: domain, design: highlight.paper.design)
                .padding(.top, 8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cogniCard()
    }
}

// MARK: - Library

private struct StudyCard: View {
    let paper: StudyPaper
    let domain: String

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                StudyTags(domain: domain, design: paper.design)
                Text(paper.title)
                    .font(.labHeading)
                    .foregroundStyle(.ink)
                    .multilineTextAlignment(.leading)
                    .padding(.top, 18)
                Text(verbatim: "\(paper.authors), \(paper.year), \(paper.journal)")
                    .font(.subheadline)
                    .foregroundStyle(.muted)
                    .lineLimit(2)
                    .padding(.top, 6)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(18)
            HStack(spacing: 10) {
                Text(paper.sample)
                    .font(.labSmall.weight(.medium))
                    .kerning(0.26)
                    .foregroundStyle(.ink)
                    .lineLimit(1)
                Spacer(minLength: 0)
                if let url = paper.url {
                    Link("Read", destination: url)
                        .buttonStyle(.cogniPill(.compact))
                        .accessibilityHint("Opens the paper")
                }
            }
            .padding(.leading, 18)
            .padding(.trailing, 10)
            .frame(minHeight: 52)
            .background(.raised)
        }
        .background(.card)
        .clipShape(.rect(cornerRadius: 16, style: .continuous))
    }
}

// The site's tag row: domain, a short rule, study design. Stacks when the pair
// is too wide for the card.
private struct StudyTags: View {
    let domain: String
    let design: String

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 10) {
                Eyebrow(domain).lineLimit(1)
                Rectangle()
                    .fill(.line)
                    .frame(width: 1, height: 10)
                    .accessibilityHidden(true)
                Eyebrow(design).lineLimit(1)
            }
            VStack(alignment: .leading, spacing: 4) {
                Eyebrow(domain)
                Eyebrow(design)
            }
        }
    }
}

// A domain filter chip, like the site's: surface grey with muted text, the
// picked one filled with the action colour.
private struct StudyChip: View {
    let title: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(title, action: action)
            .buttonStyle(StudyChipStyle(selected: selected))
            .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

private struct StudyChipStyle: ButtonStyle {
    let selected: Bool

    func makeBody(configuration: Configuration) -> some View {
        let fill: Color = selected
            ? (configuration.isPressed ? .cogniAccentDeep : .cogniAccent)
            : (configuration.isPressed ? .cogniLine : .cogniCard)
        configuration.label
            .font(.system(size: 14, weight: .medium))
            .kerning(0.42)
            .lineLimit(1)
            .foregroundStyle(selected ? Color.cogniOnAccent : Color.cogniMuted)
            .padding(.horizontal, 14)
            .frame(height: 34)
            .background(fill, in: .rect(cornerRadius: 12, style: .continuous))
            .contentShape(.rect(cornerRadius: 12, style: .continuous))
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

// MARK: - Data

private struct StudyDomain: Codable, Identifiable, Hashable {
    let id: String
    let label: String
}

private struct StudyPaper: Codable, Identifiable, Hashable {
    let domain: String
    let design: String
    let sample: String
    let title: String
    let authors: String
    let year: Int
    let journal: String
    let doi: String

    var id: String { doi }
    var url: URL? { doi.isEmpty ? nil : URL(string: "https://doi.org/\(doi)") }

    enum CodingKeys: String, CodingKey {
        case domain = "d", sample = "n"
        case design, title, authors, year, journal, doi
    }
}

private struct StudyFeature: Codable, Hashable {
    let doi: String
    let blurb: String
}

// A featured paper joined to its library entry.
private struct StudyHighlight: Identifiable {
    let paper: StudyPaper
    let blurb: String

    var id: String { paper.doi }

    // "Jaeggi et al. (2008)", the site's heading: the first author's surname.
    var heading: String {
        let first = paper.authors.components(separatedBy: ",")[0].components(separatedBy: " &")[0]
        let more = paper.authors.contains(",") || paper.authors.contains("&")
        return "\(first)\(more ? " et al." : "") (\(paper.year))"
    }
}

private struct StudyLibrary: Codable {
    let domains: [StudyDomain]
    let studies: [StudyPaper]
    let featured: [StudyFeature]

    static let shared: StudyLibrary = {
        guard let url = Bundle.main.url(forResource: "studies", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let library = try? JSONDecoder().decode(StudyLibrary.self, from: data)
        else { return StudyLibrary(domains: [], studies: [], featured: []) }
        return library
    }()

    var highlights: [StudyHighlight] {
        featured.compactMap { f in
            studies.first { $0.doi == f.doi }.map { StudyHighlight(paper: $0, blurb: f.blurb) }
        }
    }

    func label(for paper: StudyPaper) -> String {
        domains.first { $0.id == paper.domain }?.label ?? paper.domain
    }
}

#Preview {
    StudiesView()
        .tint(.cogniAccent)
}
