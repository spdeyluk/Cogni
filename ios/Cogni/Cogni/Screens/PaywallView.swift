import SwiftUI

// The Pass offer, from the site's pricing modal: hero, the four-week
// timeline, what Pass includes, one product in two billing periods, one teal
// action. Prices are the web's placeholders until StoreKit 2 supplies
// Product.displayPrice for the two ids below.
struct PaywallView: View {
    @Environment(AppModel.self) private var model
    var embedded = false                 // inside onboarding: "Not now" instead of a close button
    var onClose: () -> Void
    var onContinue: (() -> Void)? = nil

    struct Plan: Identifiable {
        let id: String
        let period: String
        let price: String
        let sub: String
        let flag: String
        let flagged: Bool
    }

    static let plans: [Plan] = [
        Plan(id: "com.spidey.cogni.pro.yearly", period: "year", price: "59,99 €", sub: "1,15 € a week", flag: "Save 86%", flagged: true),
        Plan(id: "com.spidey.cogni.pro.weekly", period: "week", price: "8,99 €", sub: "Billed weekly", flag: "Flexible", flagged: false)
    ]

    private struct Step {
        let symbol: String
        let title: String
        let body: String
    }

    private static let timeline: [Step] = [
        Step(symbol: "checkmark.circle", title: "Day 1 · Your baseline", body: "A short test sets your starting focus, memory and speed."),
        Step(symbol: "hourglass", title: "Day 3 · Training buys time", body: "Every minute you train adds to a screen-time balance you control."),
        Step(symbol: "scope", title: "Week 2 · Better focus, easier learning", body: "Attention holds longer and new material sticks in fewer passes."),
        Step(symbol: "chart.line.uptrend.xyaxis", title: "Week 4 · Your first report", body: "See what improved, how much time you took back, and what to train next.")
    ]

    private static let includes = [
        "Your IQ score and the full report",
        "Every step of your plan to reverse brainrot",
        "Your retest, scored and compared"
    ]

    @State private var selected = PaywallView.plans[0].id

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    VStack(spacing: 10) {
                        TealOrb(symbol: "brain.head.profile", size: 72)
                        Text("Lock in your custom 4\u{2011}week plan")
                            .font(.title.weight(.bold))
                            .multilineTextAlignment(.center)
                        Text("Unlock every exercise, your full history, and the tools that keep the habit going.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                    }
                    .padding(.top, embedded ? 24 : 4)
                    .padding(.horizontal, 8)

                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(Array(Self.timeline.enumerated()), id: \.offset) { i, step in
                            let last = i == Self.timeline.count - 1
                            HStack(alignment: .top, spacing: 14) {
                                VStack(spacing: 0) {
                                    Image(systemName: step.symbol)
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(Color.cogniTeal)
                                        .frame(width: 34, height: 34)
                                        .background(Color.cogniTeal.opacity(0.12), in: Circle())
                                    if !last {
                                        Rectangle()
                                            .fill(.primary.opacity(0.08))
                                            .frame(width: 2)
                                            .frame(maxHeight: .infinity)
                                    }
                                }
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(step.title).font(.subheadline.weight(.semibold))
                                    Text(step.body).font(.footnote).foregroundStyle(.secondary)
                                }
                                .padding(.bottom, last ? 0 : 16)
                                Spacer(minLength: 0)
                            }
                            .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .cogniCard()

                    VStack(alignment: .leading, spacing: 10) {
                        Text("Everything in Cogni Pass").font(.headline)
                        ForEach(Self.includes, id: \.self) { feature in
                            HStack(spacing: 10) {
                                Image(systemName: "checkmark")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(.white)
                                    .frame(width: 20, height: 20)
                                    .background(LinearGradient.cogniTeal, in: Circle())
                                Text(feature).font(.subheadline)
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cogniCard()

                }
                .padding(16)
                .padding(.bottom, 8)
            }
            .background(.screen)
            // The offer and the action stay on screen; the case for them scrolls.
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 10) {
                        HStack(spacing: 10) {
                            ForEach(Self.plans) { plan in
                                PlanCard(plan: plan, selected: selected == plan.id) {
                                    withAnimation(.snappy(duration: 0.2)) { selected = plan.id }
                                }
                            }
                        }
                        .accessibilityElement(children: .contain)
                        .accessibilityLabel("Billing period")

                        Button {
                            continueTapped()
                        } label: {
                            Label("Continue", systemImage: "arrow.right")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.cogniPill)
                        .padding(.top, 4)
                        Text("Renews automatically. Cancel anytime.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        HStack(spacing: 6) {
                            Button("Restore purchases") {}
                            Text("·")
                            Button("Terms") {}
                            Text("·")
                            Button("Privacy") {}
                        }
                        .buttonStyle(.plain)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        if embedded {
                            Button("Not now") { onClose() }
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(.secondary)
                                .padding(.top, 8)
                        }
                }
                .padding(.horizontal, 16)
                .padding(.top, 12)
                .padding(.bottom, 8)
                .background(.screen)
                .overlay(alignment: .top) { Rectangle().fill(.primary.opacity(0.07)).frame(height: 1) }
            }
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if !embedded {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Close", systemImage: "xmark") { onClose() }
                    }
                }
            }
        }
    }

    private func continueTapped() {
        // Stand-in until StoreKit 2 is wired: the purchase succeeds at once.
        model.hasPass = true
        (onContinue ?? onClose)()
    }
}

private struct PlanCard: View {
    let plan: PaywallView.Plan
    let selected: Bool
    var onPick: () -> Void

    var body: some View {
        Button(action: onPick) {
            VStack(alignment: .leading, spacing: 8) {
                Pill(plan.flag, tint: plan.flagged ? .cogniTeal : .secondary, filled: plan.flagged)
                HStack(alignment: .firstTextBaseline, spacing: 2) {
                    Text(plan.price).font(.title3.weight(.bold))
                    Text("/\(plan.period)").font(.footnote).foregroundStyle(.secondary)
                }
                Text(plan.sub).font(.caption).foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
            .background(.card, in: .rect(cornerRadius: 18, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(selected ? Color.cogniTeal : .primary.opacity(0.07), lineWidth: selected ? 2 : 1)
            }
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

#Preview {
    PaywallView(onClose: {})
        .environment(AppModel())
        .tint(.cogniTeal)
}
