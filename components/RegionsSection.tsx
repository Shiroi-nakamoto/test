export default function RegionsSection() {
    return (
      <section className="bg-gray-100 p-8 rounded-xl shadow mt-10">
        <h3 className="text-2xl font-bold mb-4">Régions analysées</h3>
  
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {["France", "Canada", "Belgique", "Suisse"].map((r) => (
            <div key={r} className="bg-white p-4 rounded-lg shadow">
              <p className="font-semibold">{r}</p>
            </div>
          ))}
        </div>
      </section>
    );
  }

// update v1.1
