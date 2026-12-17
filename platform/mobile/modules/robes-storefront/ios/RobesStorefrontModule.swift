import ExpoModulesCore
import StoreKit

// The country of her App Store account (home country, 14 Dec 2026): StoreKit's storefront, as
// ISO 3166 alpha-3 ("USA", "GBR"). It names the store she downloaded Robes from, wherever she is
// standing, so it starts her home country better than her timezone does. Nothing is bought and
// nothing is asked of her: nil when the phone has no storefront (signed out of the App Store,
// the Simulator without a StoreKit configuration). Read by mobile/src/lib/storefront.tsx.
public class RobesStorefrontModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RobesStorefront")

    AsyncFunction("countryCode") { () async -> String? in
      await Storefront.current?.countryCode
    }
  }
}
