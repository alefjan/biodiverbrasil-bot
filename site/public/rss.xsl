<?xml version="1.0" encoding="utf-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
<xsl:output method="html" encoding="utf-8"/>
<xsl:template match="/">
<html lang="pt-BR">
<head>
<meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<title><xsl:value-of select="rss/channel/title"/> · RSS</title>
<style>
body{margin:0;background:#FFF4E0;color:#1A1238;font:600 17px/1.55 'Segoe UI',system-ui,sans-serif}
main{max-width:680px;margin:0 auto;padding:24px 16px 40px}
.caixa{background:#FFD23F;border:4px solid #1A1238;border-radius:18px;padding:14px 16px;box-shadow:5px 5px 0 #1A1238;margin-bottom:26px}
h1{font-size:28px;margin:0 0 6px}
li{margin:14px 0}a{color:#1A1238;font-weight:900}small{opacity:.75}
</style>
</head>
<body><main>
<div class="caixa">
<p><b>Isto é um feed RSS</b> (<span lang="en">this is an RSS feed</span>). Copie o endereço desta página e cole num leitor de RSS para receber as novidades do site. Saiba mais em <a href="/como-seguir/">Como seguir</a>.</p>
</div>
<h1><xsl:value-of select="rss/channel/title"/></h1>
<p><xsl:value-of select="rss/channel/description"/></p>
<ul>
<xsl:for-each select="rss/channel/item">
<li><a href="{link}"><xsl:value-of select="title"/></a><br/><xsl:value-of select="description"/><br/><small><xsl:value-of select="pubDate"/></small></li>
</xsl:for-each>
</ul>
</main></body></html>
</xsl:template>
</xsl:stylesheet>
