export default function Dashboard() {
  return (
    <div>
      <h1 className="text-2xl font-semibold mb-6">Dashboard</h1>

      <div className="grid grid-cols-3 gap-6">
        <div className="card card-hover">
          <p className="text-sm text-gray-400">Tracked Matches</p>
          <p className="text-3xl font-bold mt-1">4,688</p>
        </div>

        <div className="card card-hover">
          <p className="text-sm text-gray-400">Teams</p>
          <p className="text-3xl font-bold mt-1">16</p>
        </div>

        <div className="card card-hover">
          <p className="text-sm text-gray-400">Brawlers</p>
          <p className="text-3xl font-bold mt-1">94</p>
        </div>
      </div>
    </div>
  );
}

// update v1.1
