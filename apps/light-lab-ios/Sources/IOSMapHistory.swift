import SwiftUI
import THCSignal

struct IOSMapHistory: View {
    @State private var records: [IOSMapArchive] = []
    @State private var rejected=0
    @State private var notice=""
    var body: some View {
        List {
            if records.isEmpty { Text("No measured maps saved.").foregroundStyle(.secondary) }
            if rejected>0 { Text("\(rejected) invalid map file(s) withheld.").font(.footnote) }
            if !notice.isEmpty { Text(notice).font(.footnote) }
            ForEach(records) { record in
                NavigationLink {
                    ScrollView {
                        VStack(alignment:.leading,spacing:16) {
                            Text(record.basis.uppercased()+" · "+record.unit).font(.headline)
                            Text("Historical experimental estimates · read-only").font(.subheadline)
                            LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:4),count:record.columns),spacing:4) {
                                ForEach(record.cells.indices,id:\.self) { i in
                                    let value=record.cells[i]?.value
                                    let ratio=(value ?? 0)/max(record.maximum ?? 1,1e-12)
                                    Text(value.map{$0.formatted(.number.precision(.fractionLength(0)))} ?? "—")
                                        .font(.caption.monospacedDigit()).minimumScaleFactor(0.5)
                                        .frame(maxWidth:.infinity,minHeight:48)
                                        .background(value == nil ? Color.secondary.opacity(0.12) : Color.green.opacity(0.15+0.65*min(1,ratio)),in:RoundedRectangle(cornerRadius:6))
                                        .accessibilityLabel("Row \(i/record.columns+1), column \(i%record.columns+1), "+(value.map{$0.formatted()+" "+record.unit} ?? "unmeasured"))
                                }
                            }
                            Text("\(record.measuredCount) / \(record.cells.count) measured")
                            if let low=record.minimum,let high=record.maximum,let mean=record.mean {
                                Text("Min \(low.formatted()) · Mean \(mean.formatted()) · Max \(high.formatted())").font(.footnote)
                            }
                            if let u=record.uniformity { Text("Min/mean uniformity: \(u.formatted(.percent.precision(.fractionLength(1))))") }
                            Text("Setup: "+record.calibrationEvidence.physicalUnit+" · "+record.calibrationEvidence.diffuser+" · "+record.calibrationEvidence.spectrum).font(.footnote)
                            if let data=record.encoded(),let json=String(data:data,encoding:.utf8) {
                                ShareLink(item:json){Label("Export map JSON",systemImage:"square.and.arrow.up")}
                            }
                        }.padding()
                    }.navigationTitle("Saved map")
                } label: {
                    VStack(alignment:.leading) {
                        Text("\(record.rows) × \(record.columns) · "+record.basis.uppercased())
                        Text(record.created.formatted(date:.abbreviated,time:.shortened)+" · \(record.measuredCount) points").font(.caption)
                    }
                }
            }.onDelete { offsets in
                for record in offsets.map({records[$0]}) {
                    do {try LocalMapArchive.remove(record)}
                    catch {notice="Could not delete map: "+error.localizedDescription}
                }
                refresh()
            }
        }.navigationTitle("Saved maps").task{refresh()}
    }
    private func refresh(){
        do {let listing=try LocalMapArchive.list();records=listing.records;rejected=listing.rejected}
        catch {notice="Could not load maps: "+error.localizedDescription}
    }
}
