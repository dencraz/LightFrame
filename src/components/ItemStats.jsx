export default function ItemStats({ items, visibleCount, favoriteCount }) {
  return (
    <div className="lf-portfolio-stats" aria-label="Статистика портфолио">
      <span>Всего: <strong>{items.length}</strong></span>
      <span>Показано: <strong>{visibleCount}</strong></span>
      <span>Избранное: <strong>{favoriteCount}</strong></span>
    </div>
  );
}
