import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config/marketing_urls.dart';

/// A true app-link entry point. The recipient gets the selected public snapshot,
/// even signed out. The full interactive recipient experience uses a browser
/// custom tab rather than substituting the sender's chart or re-entering the
/// same App Link through an external-app redirect.
class SharedCardScreen extends StatefulWidget {
  const SharedCardScreen({super.key, required this.id});
  final String id;

  @override
  State<SharedCardScreen> createState() => _SharedCardScreenState();
}

class _SharedCardScreenState extends State<SharedCardScreen> {
  bool _error = false;
  Future<void> _open(Uri uri) async {
    try {
      final opened = await launchUrl(uri, mode: LaunchMode.inAppBrowserView);
      if (!opened && mounted) setState(() => _error = true);
    } catch (_) {
      if (mounted) setState(() => _error = true);
    }
  }
  @override
  Widget build(BuildContext context) {
    final lang = Localizations.localeOf(context).languageCode;
    final c = switch (lang) {
      'te' => {'title':'షేర్ చేసిన కార్డ్', 'open':'పూర్తి రీడింగ్ చూడండి', 'copy':'లింక్ కాపీ', 'copied':'లింక్ కాపీ అయింది', 'missing':'ఈ కార్డ్ ఇప్పుడు అందుబాటులో లేదు.', 'failure':'బ్రౌజర్ తెరవలేకపోయాం. లింక్ కాపీ చేసి తెరవండి.', 'back':'ముహూర్తకు వెళ్ళండి'},
      'hi' => {'title':'साझा कार्ड', 'open':'पूरी रीडिंग देखें', 'copy':'लिंक कॉपी करें', 'copied':'लिंक कॉपी हुआ', 'missing':'यह कार्ड अभी उपलब्ध नहीं है।', 'failure':'ब्राउज़र नहीं खुला। लिंक कॉपी करके खोलें।', 'back':'मुहूर्त पर जाएँ'},
      _ => {'title':'Shared card', 'open':'See the full shared reading', 'copy':'Copy link', 'copied':'Link copied', 'missing':'This card is not available right now.', 'failure':'The browser could not open. Copy the link to open it there.', 'back':'Go to Muhūrta'},
    };
    final uri = MarketingUrls.publicShareUri(widget.id);
    return Scaffold(
      appBar: AppBar(title: Text(c['title']!), leading: IconButton(icon: const Icon(Icons.arrow_back), onPressed: () => context.go('/splash'))),
      body: SafeArea(child: ListView(padding: const EdgeInsets.all(18), children: [
        if (uri == null) Text(c['missing']!) else ...[
          Image.network(
            '${MarketingUrls.publicSiteBase}/api/card/${widget.id}?size=feed',
            fit: BoxFit.contain,
            errorBuilder: (_, __, ___) => Padding(padding: const EdgeInsets.all(24), child: Text(c['missing']!)),
          ),
          const SizedBox(height: 20),
          FilledButton(onPressed: () => _open(uri), child: Text(c['open']!)),
          OutlinedButton(onPressed: () async {
            await Clipboard.setData(ClipboardData(text: uri.toString()));
            if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(c['copied']!)));
          }, child: Text(c['copy']!)),
          if (_error) Text(c['failure']!),
        ],
        TextButton(onPressed: () => context.go('/splash'), child: Text(c['back']!)),
      ])),
    );
  }
}
