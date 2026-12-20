import SwiftUI

@main
struct AppleseumApp: App {
    @State private var controller = AppController()

    var body: some Scene {
        WindowGroup {
            RootTabView(controller: controller)
                .task {
                    await controller.bootstrap()
                }
                .onOpenURL { url in
                    controller.handleIncomingURL(url)
                }
        }
    }
}
