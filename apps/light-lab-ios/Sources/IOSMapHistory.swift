import SwiftUI
import THCSignal

struct IOSMapHistory: View {
    @State private var items=[IOSMapArchive]()
    @State private var notice=""
    var body:some View {
        List {
            if !notice.isEmpty{Text(notice).font(.footnote)}
            if items.isEmpty{Text("No saved maps. Accepted points are saved automatically.").foregroundStyle(.secondary)}
            if items.count>=2 {NavigationLink{IOSMapCompareView(items:items)}label:{Label("Compare saved maps",systemImage:"square.split.2x1")}}
            ForEach(items){item in
                NavigationLink{
                    if let grid=item.rebuild(){detail(item,grid)}else{Text("Map evidence unavailable")}
                }label:{
                    VStack(alignment:.leading){
                        Text("\(item.size) × \(item.size) · \(item.corpus.basis.rawValue.uppercased())")
                        Text(item.created.formatted(date:.abbreviated,time:.shortened)).font(.caption).foregroundStyle(.secondary)
                    }
                }
            }.onDelete{offsets in
                let selected=offsets.map{items[$0]}
                for item in selected{do{try LocalMapArchive.remove(item);items.removeAll{$0.id==item.id}}catch{notice="Could not delete saved map."}}
            }
        }.navigationTitle("Saved canopy maps").task{
            do{let result=try LocalMapArchive.load();items=result.items;notice=result.skipped>0 ? "\(result.skipped) unreadable maps skipped.":""}
            catch{notice="Could not load local maps."}
        }
    }
    private func detail(_ item:IOSMapArchive,_ grid:IOSMeasuredGrid)->some View {
        ScrollView{
            VStack(alignment:.leading,spacing:16){
                Text("Historical · experimental, not certified").font(.headline)
                Text(item.corpus.physicalUnit+" · "+item.corpus.diffuser+" · "+item.corpus.spectrum).font(.footnote)
                LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:4),count:grid.size),spacing:4){
                    ForEach(grid.cells.indices,id:\.self){i in
                        let v=grid.cells[i]?.value
                        Text(v.map{$0.formatted(.number.precision(.fractionLength(0)))} ?? "—")
                            .font(.caption.monospacedDigit()).minimumScaleFactor(0.5)
                            .frame(maxWidth:.infinity,minHeight:48)
                            .background(v == nil ? Color.secondary.opacity(0.12):Color.green.opacity(0.15+0.65*min(1,(v ?? 0)/max(grid.maximum ?? 1,1e-12))),in:RoundedRectangle(cornerRadius:6))
                            .accessibilityLabel("Row \(i/grid.size+1), column \(i%grid.size+1), "+(v.map{$0.formatted()} ?? "unmeasured"))
                    }
                }
                Text("\(grid.count)/\(grid.cells.count) measured · "+(grid.basis == .lux ? "lx":"µmol/m²/s"))
                if let low=grid.minimum,let mean=grid.mean,let high=grid.maximum {
                    Text("Min \(low.formatted()) · Mean \(mean.formatted(.number.precision(.fractionLength(1)))) · Max \(high.formatted())")
                }
                if let u=grid.uniformity{Text("Uniformity: \(u.formatted(.percent.precision(.fractionLength(1))))")}
                if let data=try? JSONEncoder().encode(item),let json=String(data:data,encoding:.utf8){
                    ShareLink(item:json){Label("Export map evidence",systemImage:"square.and.arrow.up")}
                }
                DisclosureGroup("3D intensity chart"){IOSGridColumnChart(grid:grid)}
                Text("Read-only. A saved map cannot be resumed as a new measurement session.").font(.footnote)
            }.padding()
        }.navigationTitle("Saved map")
    }
}
