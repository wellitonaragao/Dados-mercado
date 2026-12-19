#!/bin/sh
# Liga o RTK (github.com/rtk-ai/rtk) nas sessões do Claude Code na nuvem: ele resume
# a saída dos comandos do terminal. Baixa o programa pronto só da página oficial de
# versões e confere o SHA-256 abaixo antes de usar. Se algo falhar, a sessão segue
# sem o RTK, e o motivo aparece no início da sessão como "AVISO RTK" e fica no log.
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0

VERSAO=v0.49.0
# SHA-256 de rtk-x86_64-unknown-linux-musl.tar.gz, tirado do checksums.txt da mesma versão.
SHA256=7278231dfd7e6a730a4ab7f847b195bcf02289c2d57622b0dab75a6411100c8f
ARQUIVO=rtk-x86_64-unknown-linux-musl.tar.gz
URL="https://github.com/rtk-ai/rtk/releases/download/$VERSAO/$ARQUIVO"
DESTINO="$HOME/.local/bin"
LOG="$HOME/.cache/rtk/instalar.log"

falha() {
  mkdir -p "$(dirname "$LOG")"
  printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" >> "$LOG"
  echo "AVISO RTK: o RTK não foi ligado nesta sessão. Motivo: $1 Detalhe em $LOG. Regra no CLAUDE.md, seção \"Saída de comandos (RTK)\"."
  [ -n "$tmp" ] && rm -rf "$tmp"
  exit 0
}

if [ ! -x "$DESTINO/rtk" ] || ! "$DESTINO/rtk" --version 2>/dev/null | grep -q "${VERSAO#v}"; then
  tmp=$(mktemp -d) || falha "não consegui criar pasta temporária."
  erro=$(curl -fsSL --max-time 30 "$URL" -o "$tmp/rtk.tgz" 2>&1) \
    || falha "download de $URL falhou ($erro)."
  obtido=$(sha256sum "$tmp/rtk.tgz" | cut -d' ' -f1)
  [ "$obtido" = "$SHA256" ] \
    || falha "assinatura não confere (esperada $SHA256, obtida $obtido)."
  tar -xzf "$tmp/rtk.tgz" -C "$tmp" rtk 2>/dev/null \
    || falha "o pacote baixado não tem o programa rtk."
  { mkdir -p "$DESTINO" && install -m 755 "$tmp/rtk" "$DESTINO/rtk"; } 2>/dev/null \
    || falha "sem permissão para instalar em $DESTINO."
  rm -rf "$tmp"
  "$DESTINO/rtk" --version 2>/dev/null | grep -q "${VERSAO#v}" \
    || falha "o programa instalado não roda ou não é a versão $VERSAO."
fi

# Os comandos reescritos chamam "rtk": garante que ele está no PATH do Bash.
[ -n "$CLAUDE_ENV_FILE" ] && echo "export PATH=\"$DESTINO:\$PATH\"" >> "$CLAUDE_ENV_FILE"
exit 0
