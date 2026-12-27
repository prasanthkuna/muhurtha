// Play Store, share landing, and referral URLs (compile-time overrides).

abstract final class MarketingUrls {
  static const publicSiteBase = 'https://muhurtha-app.vercel.app';
  static const shareSiteBase = publicSiteBase;

  static const playStoreListing = String.fromEnvironment(
    'PLAY_STORE_URL',
    defaultValue:
        'https://play.google.com/store/apps/details?id=app.muhurta',
  );

  /// All new share links use opaque card IDs on the same public web landing.
  static Uri? publicShareUri(String shareId) {
    if (!RegExp(r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$').hasMatch(shareId)) return null;
    return Uri.parse('$publicSiteBase/s/$shareId');
  }

  static String shareCardLanding(String shareId, {String? referrerProfileId}) =>
      publicShareUri(shareId)?.toString() ?? '$publicSiteBase/welcome';

  static String playStoreWithReferrer(String referrerProfileId) {
    final ref = referrerProfileId.trim();
    if (ref.isEmpty) return playStoreListing;
    final encoded = Uri.encodeComponent('ref=$ref');
    final joiner = playStoreListing.contains('?') ? '&' : '?';
    return '$playStoreListing${joiner}referrer=$encoded';
  }

  /// Short label printed on share images.
  static String get playStoreLabel => 'Explore Muhūrta';
}
