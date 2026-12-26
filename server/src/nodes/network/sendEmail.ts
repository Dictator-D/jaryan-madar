import nodemailer from 'nodemailer';
import type { ServerNodeModule } from '../../engine/types.js';

export const sendEmailNode: ServerNodeModule = {
  meta: {
    type: 'send_email',
    category: 'network',
    nameFa: 'ارسال ایمیل (SMTP)',
    nameEn: 'Send Email (SMTP)',
    descriptionFa: 'ارسال ایمیل واقعی با nodemailer و اطلاعات SMTP رمزنگاری‌شده در گاوصندوق',
    descriptionEn: 'Real email delivery via nodemailer using encrypted SMTP credentials',
    icon: 'Mail',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'وضعیت ارسال', labelEn: 'Result' }],
    fields: [
      {
        key: 'credentialId',
        type: 'credential',
        credentialType: 'smtp',
        labelFa: 'اطلاعات SMTP (از گاوصندوق)',
        labelEn: 'SMTP Credential',
        required: true,
      },
      {
        key: 'from',
        type: 'string',
        labelFa: 'فرستنده (From)',
        labelEn: 'From Address',
        supportsExpression: true,
        required: true,
      },
      {
        key: 'to',
        type: 'string',
        labelFa: 'گیرنده (To)',
        labelEn: 'To Address',
        supportsExpression: true,
        required: true,
      },
      {
        key: 'subject',
        type: 'string',
        labelFa: 'موضوع (Subject)',
        labelEn: 'Subject',
        supportsExpression: true,
        required: true,
      },
      {
        key: 'bodyType',
        type: 'select',
        labelFa: 'قالب متن',
        labelEn: 'Body Format',
        defaultValue: 'text',
        options: [
          { value: 'text', labelFa: 'متن ساده', labelEn: 'Plain Text' },
          { value: 'html', labelFa: 'HTML', labelEn: 'HTML' },
        ],
      },
      {
        key: 'body',
        type: 'textarea',
        labelFa: 'متن ایمیل',
        labelEn: 'Email Body',
        supportsExpression: true,
        defaultValue: '',
      },
    ],
    defaultConfig: {
      from: '',
      to: '',
      subject: '',
      bodyType: 'text',
      body: '',
    },
  },
  async execute(config, ctx) {
    const cred = ctx.getCredential(String(config.credentialId || ''));
    if (!cred) throw new Error('SMTP credential is required.');
    const host = cred.metadata.host || cred.secret.host || '';
    const port = Number(cred.metadata.port || cred.secret.port || 587);
    const user = cred.metadata.username || cred.secret.username || '';
    const pass = cred.secret.password || cred.secret.value || '';
    if (!host) throw new Error('SMTP host is missing in the selected credential.');

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user ? { user, pass } : undefined,
    });

    const first = ctx.inputItems[0] || {};
    const from = String(ctx.resolveExpression(config.from || '', first, 0)).trim();
    const to = String(ctx.resolveExpression(config.to || '', first, 0)).trim();
    const subject = String(ctx.resolveExpression(config.subject || '', first, 0));
    const body = String(ctx.resolveExpression(config.body || '', first, 0));
    const isHtml = config.bodyType === 'html';

    const info = await transporter.sendMail({
      from,
      to,
      subject,
      ...(isHtml ? { html: body } : { text: body }),
    });

    return {
      outputs: {
        main: [
          {
            messageId: info.messageId,
            accepted: info.accepted,
            rejected: info.rejected,
            response: info.response,
          },
        ],
      },
    };
  },
};
