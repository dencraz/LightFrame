export default function Contacts({ content = {}, onBooking }) {
  const email = content.contact_email || 'hello@example.com';
  const phone = content.contact_phone || '';
  const hours = content.contact_hours || 'Пн–Вс, 10:00–20:00';
  const telegram = content.social_telegram || '';
  const vk = content.social_vk || '';
  const socials = [
    telegram && { href: telegram, label: 'Telegram' },
    vk && { href: vk, label: 'VK' },
  ].filter(Boolean);

  return (
    <section className="lf-section lf-contacts" id="contacts">
      <div className="lf-container">
        <div className="lf-contacts__head">
          <div>
            <p className="lf-eyebrow">{content.contacts_eyebrow || 'КОНТАКТЫ'}</p>
            <h2 className="lf-section-title">{content.contacts_title || 'Давайте сохраним вашу историю.'}</h2>
          </div>
          <p className="lf-section-note lf-contacts__lead">
            {content.contacts_text || 'Свяжитесь удобным способом, чтобы обсудить дату, локацию и детали съёмки.'}
          </p>
        </div>

        <div className="lf-contacts__grid">
          <article className="lf-contacts__card lf-contacts__card--accent">
            <span className="lf-contacts__label">ЗАЯВКА</span>
            <h3>Расскажите об идее</h3>
            <p>Подберём формат, локацию и время. Отвечу в течение дня и помогу подготовиться к съёмке.</p>
            <button className="lf-btn lf-btn--primary" type="button" onClick={() => onBooking?.()}>
              Оставить заявку
            </button>
          </article>

          <article className="lf-contacts__card">
            <span className="lf-contacts__label">ПОЧТА</span>
            <a className="lf-contacts__value" href={`mailto:${email}`}>{email}</a>
            <p>Для вопросов по съёмке, переносу даты и готовым материалам.</p>
          </article>

          {phone ? (
            <article className="lf-contacts__card">
              <span className="lf-contacts__label">ТЕЛЕФОН</span>
              <a className="lf-contacts__value" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a>
              <p>Звонки и сообщения в рабочее время.</p>
            </article>
          ) : null}

          <article className="lf-contacts__card">
            <span className="lf-contacts__label">ГРАФИК</span>
            <span className="lf-contacts__value">{hours}</span>
            <p>Съёмки — по предварительной договорённости, в будни и выходные.</p>
            {socials.length > 0 && (
              <div className="lf-contacts__socials">
                {socials.map((social) => (
                  <a key={social.label} href={social.href} target="_blank" rel="noreferrer">{social.label}</a>
                ))}
              </div>
            )}
          </article>
        </div>
      </div>
    </section>
  );
}
