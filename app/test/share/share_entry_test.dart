import 'package:flutter_test/flutter_test.dart';
import 'package:muhurta/core/config/marketing_urls.dart';
import 'package:muhurta/core/growth/growth_bootstrap.dart';
import 'package:muhurta/core/share/share_card_service.dart';

const id = '11111111-1111-4111-8111-111111111111';
void main() {
  test('canonical and legacy card links retain only an opaque card ID', () {
    expect(sharedCardId(Uri.parse('https://muhurtha-app.vercel.app/s/$id')), id);
    expect(sharedCardId(Uri.parse('https://muhurta-legal.vercel.app/c/$id?ref=legacy')), id);
    expect(sharedCardId(Uri.parse('https://evil.example/s/$id')), isNull);
    expect(sharedCardId(Uri.parse('http://muhurtha-app.vercel.app/s/$id')), isNull);
    expect(sharedCardId(Uri.parse('https://muhurtha-app.vercel.app/s/not-a-card')), isNull);
    expect(MarketingUrls.shareCardLanding(id, referrerProfileId: 'private'), 'https://muhurtha-app.vercel.app/s/$id');
  });
  test('native shares only typed display fields, no private question context', () {
    final draft = nativeShareDraft(sourceType: 'ask_answer', locale: 'te', title: 'A thought', body: 'A public excerpt', contextLine: 'Private question');
    expect(draft['source'], 'ask');
    expect(draft['type'], 'ask');
    expect(draft['data'], {'title':'A thought', 'body':'A public excerpt'});
    expect(draft.containsKey('publicConsent'), false);
  });
}
