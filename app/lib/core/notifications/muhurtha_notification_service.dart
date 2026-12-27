import 'dart:io';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final muhurthaNotificationServiceProvider =
    Provider<MuhurthaNotificationService>((ref) => MuhurthaNotificationService());

/// Legacy scheduling is retired. Don't recreate stale alerts or ask for
/// permission until native delivery is available.
class MuhurthaNotificationService {
  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  Future<void>? _retirement;

  Future<void> retireLegacyAlerts() async {
    if (!Platform.isAndroid && !Platform.isIOS) return;
    return _retirement ??= _cancelLegacy().whenComplete(() => _retirement = null);
  }

  Future<void> _cancelLegacy() async {
    await _plugin.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('@drawable/notification_icon'),
        iOS: DarwinInitializationSettings(
          requestAlertPermission: false,
          requestBadgePermission: false,
          requestSoundPermission: false,
        ),
      ),
    );
    // Only app-owned retired scheduled payloads; preserve other reminders.
    const legacy = {'muhurtha://today', 'muhurtha://timing'};
    final pending = await _plugin.pendingNotificationRequests();
    for (final item in pending) {
      if (legacy.contains(item.payload)) await _plugin.cancel(id: item.id);
    }
    if (Platform.isAndroid) {
      final active = await _plugin.getActiveNotifications();
      for (final item in active) {
        final id = item.id;
        if (item.channelId == 'muhurta_timing' && id != null) {
          await _plugin.cancel(id: id);
        }
      }
    }
  }

  Future<void> syncNextWeek() => retireLegacyAlerts();
  Future<bool> requestNotificationPermission() async => false;
}
