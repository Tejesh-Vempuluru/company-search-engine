
import { BookOpen } from 'lucide-react';
import SearchBar from '../components/SearchBar';

function SearchPage() {
  return (
    <div className="mx-auto max-w-4xl">

      <div className="mb-10 mt-10 text-center">

        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-600">
          <BookOpen size={32} />
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
          Search your knowledge
        </h1>

        <p className="mt-3 text-base text-slate-500">
          Find the right information across your documents.
        </p>

      </div>

      <SearchBar />

    </div>
  );
}

export default SearchPage;
