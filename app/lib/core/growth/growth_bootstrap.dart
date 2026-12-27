import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:muhurta/core/analytics/app_analytics.dart';
import 'package:muhurta/core/growth/referral_service.dart';
import 'package:muhurta/core/config/marketing_urls.dart';
import 'package:muhurta/app/router.dart';

/// Deep links (share landing /c/{id}?ref=) + product analytics bootstrap.
final growthBootstrapProvider = Provider<GrowthBootstrap>((ref) {
  return GrowthBootstrap(ref);
});

class GrowthBootstrap {
  GrowthBootstrap(this._ref);

  final Ref _ref;
  StreamSubscription<Uri>? _linkSub;
  var _started = false;

  Future<void> start() async {
    if (_started) return;
    _started = true;

    unawaited(_ref.read(appAnalyticsProvider).appOpen());

    final appLinks = AppLinks();
    final initial = await appLinks.getInitialLink();
    await _handleUri(initial);

    _linkSub = appLinks.uriLinkStream.listen(_handleUri);
  }

  Future<void> _handleUri(Uri? uri) async {
    if (uri == null) return;
    final id = sharedCardId(uri);
    if (id != null) {
      // Never substitute the sender's profile or route to a generic native home.
      // Public card preview works even without a native session.
      _ref.read(goRouterProvider).go('/shared/$id');
      return;
    }
    if (uri.scheme != 'https' || uri.host != 'muhurta-legal.vercel.app') return;
    await ReferralService.captureFromUri(uri);
    final ref = uri.queryParameters['ref']?.trim();
    if (ref != null && ref.isNotEmpty) {
      await _ref.read(appAnalyticsProvider).referralLinkOpened(
            referrerId: ref,
          );
    }
  }

  void dispose() {
    unawaited(_linkSub?.cancel());
    _linkSub = null;
    _started = false;
  }
}

/// Restrict incoming links to known HTTPS hosts and opaque card IDs only.
String? sharedCardId(Uri uri) {
  if (uri.scheme != 'https' || uri.pathSegments.length != 2) return null;
  final current = uri.host == 'muhurtha-app.vercel.app' && uri.pathSegments.first == 's';
  final legacy = uri.host == 'muhurta-legal.vercel.app' && uri.pathSegments.first == 'c';
  if (!current && !legacy) return null;
  final id = uri.pathSegments[1];
  return MarketingUrls.publicShareUri(id) != null ? id : null;
}
