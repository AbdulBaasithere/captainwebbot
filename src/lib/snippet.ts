export function buildEmbedSnippet(origin: string, botId: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `<script src="${cleanOrigin}/widget.js" data-bot-id="${botId}" async></script>`;
}

export function buildShopifyThemeSnippet(origin: string, botId: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `{% comment %} captainAI Chat Agent — Paste right before </body> in layout/theme.liquid {% endcomment %}
<script src="${cleanOrigin}/widget.js" data-bot-id="${botId}" async></script>`;
}

export function buildManualInitSnippet(origin: string, botId: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `<!-- Place before </body> -->
<script>
  (function(w, d) {
    var s = d.createElement('script');
    s.src = '${cleanOrigin}/widget.js';
    s.setAttribute('data-bot-id', '${botId}');
    s.async = true;
    d.body.appendChild(s);
  })(window, document);
</script>`;
}
