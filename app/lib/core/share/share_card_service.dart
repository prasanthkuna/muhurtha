import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../analytics/app_analytics.dart';
import '../config/env.dart';
import '../config/marketing_urls.dart';
import '../data/active_chart_profile.dart';
import '../data/muhurtha_engine_api.dart';
import '../locale/locale_provider.dart';

final shareCardServiceProvider = Provider<ShareCardService>((ref) {
  return ShareCardService(ref);
});

/// Native uses the same stateless private PNG preview, typed payload, explicit
/// publication consent, server validation, deduplication and canonical /s link
/// as the PWA. No birth profile, raw answer, source ID or account name is sent.
class ShareCardService {
  ShareCardService(this._ref);
  final Ref _ref;
  bool _sharing = false;

  Future<void> shareInsight({
    required BuildContext context,
    required String sourceType,
    required Map<String, Object?> payload,
    String? sourceId,
    String? sectionLabel,
  }) async {
    final title = payload['title']?.toString().trim() ?? 'Muhūrta';
    final body = sourceType == 'ask_answer'
        ? payload['shareHook']?.toString().trim() ?? ''
        : _first(payload, const ['body', 'shareHook', 'highlight', 'summary', 'simpleLine']);
    // Never use a private question or direct answer as the default shared excerpt.
    if (body.isEmpty) throw StateError('No shareable excerpt is available.');
    await shareExact(context: context, title: title, body: body, sourceType: sourceType, sourceId: sourceId, sectionLabel: sectionLabel);
  }

  Future<void> shareExact({
    required BuildContext context,
    required String title,
    required String body,
    String contextLine = '',
    String sourceType = 'generic_card',
    String? sourceId,
    String? sectionLabel,
    Map<String, Object?>? serverPayload,
  }) async {
    if (_sharing) return;
    if (!Env.hasSupabase) throw StateError('Sign in to share.');
    // Native has no consent UI for a saved child/partner/friend chart yet.
    if (_ref.read(activeChartProfileIdProvider) != null) {
      throw StateError('Switch to your own reading to share a card.');
    }
    _sharing = true;
    try {
      final locale = _ref.read(birthPackProvider).valueOrNull?.locale ??
          _ref.read(localeProvider).languageCode;
      final draft = nativeShareDraft(
        sourceType: sourceType, locale: locale, title: title, body: body,
        contextLine: contextLine,
      );
      await _ref.read(appAnalyticsProvider).shareTapped(sourceType: sourceType);
      if (!context.mounted) return;
      await _ref.read(appAnalyticsProvider).sharePreviewOpened(sourceType: sourceType);
      if (!context.mounted) return;

      final selection = await showModalBottomSheet<_Choice>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => _NativeSharePreview(
          locale: locale,
          load: (size) => _request('/api/share/preview', {...draft, 'size': size}, image: true),
        ),
      );
      if (selection == null || !context.mounted) return;

      final published = await _request('/api/share', {...draft, 'publicConsent': true});
      final json = jsonDecode(utf8.decode(published)) as Map<String, dynamic>;
      final id = json['id']?.toString() ?? '';
      final uri = MarketingUrls.publicShareUri(id);
      if (uri == null) throw StateError('Sharing did not return a valid card.');
      final caption = json['caption']?.toString() ?? uri.toString();
      if (!context.mounted) return;
      if (selection.copyLink) {
        await Clipboard.setData(ClipboardData(text: uri.toString()));
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_copy(locale)['copied']!)));
        }
        await _ref.read(appAnalyticsProvider).shareCompleted(sourceType: sourceType, shareId: id);
      } else {
        final box = context.findRenderObject() as RenderBox?;
        final origin = box == null ? null : box.localToGlobal(Offset.zero) & box.size;
        final result = await Share.shareXFiles(
          [XFile.fromData(selection.bytes, mimeType: 'image/png', name: 'muhurta-${selection.size}.png')],
          text: caption,
          sharePositionOrigin: origin,
        );
        if (result.status == ShareResultStatus.success) {
          await _ref.read(appAnalyticsProvider).shareCompleted(sourceType: sourceType, shareId: id);
        }
      }
      // If the OS cancels after explicit publication, the link remains in My shared cards
      // for owner management. We never claim that a recipient actually opened it.
    } catch (_) {
      await _ref.read(appAnalyticsProvider).shareFailed(sourceType: sourceType, reason: 'share_unavailable');
      rethrow;
    } finally { _sharing = false; }
  }

  Future<Uint8List> _request(String path, Map<String, Object?> data, {bool image = false}) async {
    final session = Supabase.instance.client.auth.currentSession;
    if (session == null) throw StateError('Sign in to share.');
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 12);
    try {
      final uri = Uri.parse('${MarketingUrls.publicSiteBase}$path');
      final request = await client.postUrl(uri).timeout(const Duration(seconds: 15));
      // Do not forward an access token across redirects.
      request.followRedirects = false;
      request.headers.contentType = ContentType.json;
      request.headers.set(HttpHeaders.authorizationHeader, 'Bearer ${session.accessToken}');
      request.write(jsonEncode(data));
      final response = await request.close().timeout(const Duration(seconds: 20));
      if (response.statusCode != 200) {
        await response.drain<void>();
        if (response.statusCode == 401) throw StateError('Sign in again to share.');
        if (response.statusCode == 400) throw StateError('This content cannot safely be shared.');
        throw StateError('Sharing is unavailable. Please try again.');
      }
      if (image && response.headers.contentType?.mimeType != 'image/png') {
        await response.drain<void>();
        throw StateError('Card preview is unavailable.');
      }
      final bytes = BytesBuilder(copy: false);
      await for (final chunk in response.timeout(const Duration(seconds: 20))) {
        bytes.add(chunk);
        if (bytes.length > 8 * 1024 * 1024) throw StateError('Card is too large.');
      }
      return bytes.takeBytes();
    } finally { client.close(force: true); }
  }
}

Map<String, Object?> nativeShareDraft({
  required String sourceType, required String locale, required String title,
  required String body, String contextLine = '',
}) {
  final source = switch (sourceType) {
    'quick_proof' => 'past',
    'journey_phase' => 'forecast',
    'today_one_line' || 'remedy' => 'today',
    'purpose_result' => 'calendar',
    'ask_answer' => 'ask',
    _ => 'you',
  };
  // Server owns the exact length and privacy guard. Do not include raw serverPayload,
  // names, source IDs, dates of birth or free-text question context.
  return {
    'locale': locale == 'te' || locale == 'hi' ? locale : 'en',
    'source': source,
    'type': switch (source) {
      'calendar' => 'timing',
      'today' => 'today',
      'forecast' || 'past' => 'chapter',
      'ask' => 'ask',
      _ => 'decode',
    },
    'data': {
      'title': title.trim(),
      'body': body.trim(),
      if (contextLine.trim().isNotEmpty && source != 'ask') 'subtitle': contextLine.trim(),
      if (source == 'calendar') 'approximate': true,
    },
  };
}

String _first(Map<String, Object?> payload, List<String> keys) {
  for (final k in keys) {
    final value = payload[k]?.toString().trim() ?? '';
    if (value.isNotEmpty) return value;
  }
  return '';
}

Map<String, String> _copy(String locale) => switch (locale) {
  'te' => {'title': 'షేర్ చేసే కార్డ్', 'post': 'పోస్ట్ 4:5', 'status': 'స్టేటస్ 9:16', 'note': 'లింక్ ఉన్న ఎవరైనా ఈ కార్డ్ చూడగలరు. వ్యక్తిగత వివరాలు లేవని చూసుకోండి. సేవ్ చేసిన చిత్రాన్ని తర్వాత తొలగించలేం.', 'share': 'ఇమేజ్ షేర్', 'copy': 'లింక్ కాపీ', 'copied': 'లింక్ కాపీ అయింది', 'retry': 'మళ్లీ ప్రయత్నించండి', 'failed': 'కార్డ్ తయారు కాలేదు లేదా ఇందులో వ్యక్తిగత వివరాలు ఉన్నాయి.'},
  'hi' => {'title': 'साझा करने का कार्ड', 'post': 'पोस्ट 4:5', 'status': 'स्टेटस 9:16', 'note': 'लिंक वाला कोई भी यह कार्ड देख सकेगा। निजी विवरण न हों। सेव की गई तस्वीर वापस नहीं ली जा सकती।', 'share': 'तस्वीर शेयर करें', 'copy': 'लिंक कॉपी करें', 'copied': 'लिंक कॉपी हुआ', 'retry': 'फिर कोशिश करें', 'failed': 'कार्ड नहीं बन सका या उसमें निजी विवरण हैं।'},
  _ => {'title': 'Share preview', 'post': 'Post 4:5', 'status': 'Status 9:16', 'note': 'Anyone with the link can see this card. Check that it has no private details. Saved images cannot be recalled.', 'share': 'Share image', 'copy': 'Copy link', 'copied': 'Link copied', 'retry': 'Try again', 'failed': 'The card could not be prepared or contains private information.'},
};

class _Choice {
  const _Choice(this.bytes, this.size, {required this.copyLink});
  final Uint8List bytes;
  final String size;
  final bool copyLink;
}

class _NativeSharePreview extends StatefulWidget {
  const _NativeSharePreview({required this.locale, required this.load});
  final String locale;
  final Future<Uint8List> Function(String size) load;
  @override
  State<_NativeSharePreview> createState() => _NativeSharePreviewState();
}

class _NativeSharePreviewState extends State<_NativeSharePreview> {
  String _size = 'feed';
  late Future<Uint8List> _image;
  @override
  void initState() { super.initState(); _image = widget.load(_size); }
  void _select(String size) { setState(() { _size = size; _image = widget.load(size); }); }

  @override
  Widget build(BuildContext context) {
    final c = _copy(widget.locale);
    return SafeArea(child: Padding(
      padding: const EdgeInsets.all(18),
      child: SingleChildScrollView(child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(children: [
            Expanded(child: Text(c['title']!, style: Theme.of(context).textTheme.titleLarge)),
            IconButton(icon: const Icon(Icons.close), onPressed: () => Navigator.of(context).pop(), tooltip: MaterialLocalizations.of(context).closeButtonTooltip),
          ]),
          Wrap(spacing: 8, children: [
            ChoiceChip(label: Text(c['post']!), selected: _size == 'feed', onSelected: (_) => _select('feed')),
            ChoiceChip(label: Text(c['status']!), selected: _size == 'story', onSelected: (_) => _select('story')),
          ]),
          const SizedBox(height: 12),
          FutureBuilder<Uint8List>(future: _image, builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const Center(child: Padding(padding: EdgeInsets.all(24), child: CircularProgressIndicator()));
            }
            if (snap.hasError || !snap.hasData) {
              return Column(children: [Text(c['failed']!), TextButton(onPressed: () => _select(_size), child: Text(c['retry']!))]);
            }
            final bytes = snap.data!;
            return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              SizedBox(height: MediaQuery.sizeOf(context).height * .43,
                child: Image.memory(bytes, fit: BoxFit.contain, gaplessPlayback: false)),
              const SizedBox(height: 12),
              Text(c['note']!, style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: 12),
              FilledButton(onPressed: () => Navigator.of(context).pop(_Choice(bytes, _size, copyLink: false)), child: Text(c['share']!)),
              OutlinedButton(onPressed: () => Navigator.of(context).pop(_Choice(bytes, _size, copyLink: true)), child: Text(c['copy']!)),
            ]);
          }),
        ],
      )),
    ));
  }
}
