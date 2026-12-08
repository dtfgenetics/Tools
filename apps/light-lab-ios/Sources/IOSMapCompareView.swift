import SwiftUI
import THCSignal

struct IOSMapCompareView: View {
    let items:[IOSMapArchive]
    @State private var before:UUID?
    @State private var after:UUID?
    @State private var confirmed=false
    private var selectedBefore:IOSMapArchive? {items.first{$0.id==before}}
    private var selectedAfter:IOSMapArchive? {items.first{$0.id==after}}
    private var comparison:IOSMapComparison? {
        guard let a=selectedBefore,let b=selectedAfter else{return nil}
        return IOSMapComparison(before:a,after:b,sameGeometryConfirmed:confirmed)
    }
    var body:some View {
        Form{
            Section("Choose two saved maps"){
                Picker("Before",selection:$before){
                    Text("Select map").tag(UUID?.none)
                    ForEach(items){item in Text(label(item)).tag(Optional(item.id))}
                }
                Picker("After",selection:$after){
                    Text("Select map").tag(UUID?.none)
                    ForEach(items){item in Text(label(item)).tag(Optional(item.id))}
                }
                Toggle("Same grid positions, height and orientation confirmed",isOn:$confirmed)
                Text("Requires the same original calibration evidence, grid dimensions and chronological nonoverlapping captures. Geometry remains your confirmation.").font(.footnote)
            }
            if let c=comparison,let a=selectedBefore?.rebuild(),let b=selectedAfter?.rebuild(){
                Section("Before and after · shared scale"){
                    heatmap(a,maximum:c.commonMaximum,title:"Before")
                    heatmap(b,maximum:c.commonMaximum,title:"After")
                    Text("Shared maximum: "+c.commonMaximum.formatted(.number.precision(.fractionLength(1))))
                        .font(.caption)
                }
                Section("Paired measured points"){
                    Text("\(c.pairs.count) / \(c.size*c.size) paired cells")
                    LabeledContent("Before mean",value:c.beforeMean.formatted(.number.precision(.fractionLength(1))))
                    LabeledContent("After mean",value:c.afterMean.formatted(.number.precision(.fractionLength(1))))
                    LabeledContent("Mean change",value:c.pairedMeanChange.formatted(.number.precision(.fractionLength(1))))
                    if let p=c.pairedMeanPercentChange {LabeledContent("Mean change (%)",value:p.formatted(.number.precision(.fractionLength(1)))+"%")}
                    ForEach(c.pairs,id:\.index){p in
                        LabeledContent("Row \(p.index/c.size+1), column \(p.index%c.size+1)",value:p.change.formatted(.number.precision(.fractionLength(1))))
                    }
                    Text("Only overlapping measured cells are used in the means. Changes are experimental, not certified or proof of a lighting improvement.").font(.footnote)
                }
            }else{
                Section{Text("Comparison unavailable. Select different compatible maps in time order and confirm matching geometry.").foregroundStyle(.secondary)}
            }
        }.navigationTitle("Compare maps")
            .onChange(of:before){_,_ in confirmed=false}
            .onChange(of:after){_,_ in confirmed=false}
    }
    private func label(_ item:IOSMapArchive)->String{
        "\(item.size) × \(item.size) · \(item.corpus.basis.rawValue.uppercased()) · "+item.created.formatted(date:.abbreviated,time:.shortened)
    }
    private func heatmap(_ grid:IOSMeasuredGrid,maximum:Double,title:String)->some View{
        VStack(alignment:.leading){
            Text(title).font(.headline)
            LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:3),count:grid.size),spacing:3){
                ForEach(grid.cells.indices,id:\.self){i in
                    let value=grid.cells[i]?.value
                    Text(value.map{$0.formatted(.number.precision(.fractionLength(0)))} ?? "—")
                        .font(.caption.monospacedDigit()).minimumScaleFactor(0.5)
                        .frame(maxWidth:.infinity,minHeight:40)
                        .background(value == nil ? Color.secondary.opacity(0.12):Color.green.opacity(0.15+0.65*min(1,(value ?? 0)/max(maximum,1e-12))),in:RoundedRectangle(cornerRadius:6))
                        .accessibilityLabel("Row \(i/grid.size+1), column \(i%grid.size+1), "+(value.map{$0.formatted()} ?? "unmeasured"))
                }
            }
        }
    }
}
