export default function RegionsPage() {
  return (
    <div className="max-w-7xl mx-auto px-6 md:px-12 lg:px-24 pb-24">
      <header className="pt-8">
        <h1 className="text-3xl md:text-4xl font-extrabold text-white">All Regions</h1>
        <p className="mt-2 text-gray-300">View statistics for all competitive regions.</p>
      </header>

      <section className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-brown-700/50 rounded-xl p-6"> {/* placeholder */}
          <h3 className="text-lg font-bold">Region Overview</h3>
          <p className="text-sm text-gray-300 mt-2">Top teams, maps, and stats placeholders.</p>
        </div>
        <div className="bg-brown-700/50 rounded-xl p-6">
          <h3 className="text-lg font-bold">Top Teams</h3>
        </div>
        <div className="bg-brown-700/50 rounded-xl p-6">
          <h3 className="text-lg font-bold">Region Trends</h3>
        </div>
      </section>
    </div>
  );
}

// update v1.1
