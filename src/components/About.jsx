import SafeImage from './SafeImage.jsx';

const ABOUT_POINTS = [
  { title: 'Спокойный темп', text: 'Без спешки и неловких пауз — подсказываю позы и помогаю освоиться с первых минут.' },
  { title: 'Подбор образа', text: 'Помогаю выбрать локацию, время суток и одежду, чтобы кадры выглядели гармонично.' },
  { title: 'Бережный цвет', text: 'Сохраняю естественные оттенки и живые эмоции без перегруженных фильтров.' },
];

export default function About({ content = {} }) {
  return (
    <section className="lf-section lf-about" id="about">
      <div className="lf-container">
        <div className="lf-about__inner">
          <figure className="lf-about__media">
            <SafeImage
              src={content.about_image || '/images/portfolio/pine-portrait.webp'}
              alt="Атмосферная съёмка LightFrame"
            />
          </figure>
          <div className="lf-about__content">
            <p className="lf-eyebrow">{content.about_eyebrow || 'ОБО МНЕ'}</p>
            <h2 className="lf-section-title">{content.about_title || 'Естественные цвета. Настоящие эмоции.'}</h2>
            <p className="lf-about__text">
              {content.about_text ||
                'Провожу студийные и выездные съёмки: портреты, предметная фотография, косплей. Обрабатываю кадры вручную и стараюсь сохранять естественные цвета, не перегружая снимки лишними эффектами.'}
            </p>
            <div className="lf-about__highlights">
              {ABOUT_POINTS.map((point) => (
                <div className="lf-about__point" key={point.title}>
                  <h3>{point.title}</h3>
                  <p>{point.text}</p>
                </div>
              ))}
            </div>
            <p className="lf-about__sign">LightFrame</p>
          </div>
        </div>
      </div>
    </section>
  );
}
