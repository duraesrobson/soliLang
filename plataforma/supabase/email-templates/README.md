# E-mail de redefinição de senha

O Supabase usa um serviço de e-mail padrão e **não permite editar assunto nem
corpo** enquanto o projeto não tiver um SMTP próprio. Na tela
**Authentication → Emails → Reset password**, o painel mostra:

> Set up custom SMTP to edit templates.
> Emails will be sent using the default templates.

Ou seja: o fluxo de recuperação funciona, mas o e-mail sai com o texto genérico
do Supabase e remetente `noreply@mail.app.supabase.io`.

## Template pronto

O HTML está em [`redefinicao-senha.html`](./redefinicao-senha.html), com a
identidade verde/laranja da soliLang. Ele usa as variáveis do Supabase:

- `{{ .Email }}` — e-mail da conta;
- `{{ .ConfirmationURL }}` — link de redefinição.

Assunto sugerido:

```text
Redefina sua senha · soliLang
```

## Como aplicar (gratuito)

1. Crie uma conta em um provedor SMTP com plano gratuito:
   - **Brevo** — 300 e-mails/dia;
   - **Resend** — 3.000 e-mails/mês (domínio próprio ou remetente de teste);
   - **Gmail** — SMTP com senha de app, limite diário menor e remetente pessoal.
2. No Supabase: **Authentication → Emails → SMTP Settings**. Preencha host,
   porta, usuário, senha, e-mail remetente e nome **soliLang**.
3. Volte em **Authentication → Emails → Reset password**, defina o assunto e
   cole o HTML de `redefinicao-senha.html`. Salve.
4. Faça um teste real com uma conta.

## Limite do plano gratuito

Sem um domínio próprio, o **endereço** do remetente será do provedor (por
exemplo, um Gmail ou um endereço compartilhado do Brevo), mas o **nome** pode
ser “soliLang” e o assunto/corpo ficam personalizados. Para usar
`nao-responda@solilang.com`, seria necessário registrar/verificar um domínio.

Se preferir não configurar SMTP agora, o fluxo continua funcionando com o
e-mail padrão; a página `/redefinir` do site já está com a identidade da
soliLang.
