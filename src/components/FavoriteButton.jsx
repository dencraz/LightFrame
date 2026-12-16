export default function FavoriteButton({ isFavorite, onToggle, compact = false }) {
  if (compact) {
    return (
      <button
        className={`lf-heart-btn${isFavorite ? ' lf-heart-btn--active' : ''}`}
        type="button"
        aria-label={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
        aria-pressed={isFavorite}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggle();
        }}
      >
        {isFavorite ? '♥' : '♡'}
      </button>
    );
  }
  return (
    <button
      className={`lf-fav-pill${isFavorite ? ' lf-fav-pill--active' : ''}`}
      type="button"
      aria-pressed={isFavorite}
      onClick={onToggle}
    >
      <span aria-hidden="true">{isFavorite ? '♥' : '♡'}</span>
      {isFavorite ? 'В избранном' : 'В избранное'}
    </button>
  );
}
