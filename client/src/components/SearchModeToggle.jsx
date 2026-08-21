function SearchModeToggle({ mode, onChange }) {
  return (
    <div className="mode-toggle">
      <button
        className={mode === 'keyword' ? 'active' : ''}
        onClick={() => onChange('keyword')}
      >
        Keyword Search
      </button>
      <button
        className={mode === 'semantic' ? 'active' : ''}
        onClick={() => onChange('semantic')}
      >
        Smart Search
      </button>
    </div>
  );
}

export default SearchModeToggle;