import SwiftUI

struct RootTabView: View {
    @Bindable var controller: AppController

    var body: some View {
        ZStack(alignment: .top) {
            TabView(selection: $controller.selectedTab) {
                Tab("Покупки", systemImage: "bag", value: 0) {
                    PurchasesView(controller: controller)
                }

                Tab("Магазин", systemImage: "square.grid.2x2", value: 1) {
                    StoreView(controller: controller)
                }

                Tab("Аккаунт", systemImage: "person.crop.circle", value: 2) {
                    AccountView(controller: controller)
                }

                Tab("Файлы IPA", systemImage: "archivebox", value: 3) {
                    DownloadsView(controller: controller)
                }
                .badge(controller.archives.filter { $0.isActive }.count)
            }

            if let toast = controller.toastMessage {
                Button {
                    if controller.selectedTab != 3 {
                        controller.selectedTab = 3
                    }
                    controller.toastMessage = nil
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "arrow.down.circle.fill")
                            .foregroundStyle(.blue)
                        Text(toast)
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(.ultraThinMaterial, in: Capsule())
                    .shadow(radius: 6, y: 2)
                }
                .buttonStyle(.plain)
                .padding(.top, 8)
                .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .animation(.spring(duration: 0.28), value: controller.toastMessage)
    }
}
