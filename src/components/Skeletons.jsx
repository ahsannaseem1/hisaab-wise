// Content-shaped shimmering placeholders shown while data loads.
const Bone = ({ w = '100%', h = 14, r = 8, style }) => <span className="bone" style={{ width: w, height: h, borderRadius: r, ...style }} />

const Rows = ({ n = 5 }) => (
  <div className="sk-rows">
    {Array.from({ length: n }).map((_, i) => (
      <div key={i} className="sk-row">
        <Bone w={40} h={40} r={12} />
        <div className="sk-col">
          <Bone w={`${55 + ((i * 13) % 30)}%`} h={13} />
          <Bone w="30%" h={10} />
        </div>
        <Bone w={70} h={14} />
      </div>
    ))}
  </div>
)

export function OverviewSkeleton() {
  return (
    <div className="skeleton-page" aria-hidden="true">
      <div className="sk-hero">
        <Bone w="38%" h={12} />
        <Bone w="62%" h={40} r={10} />
        <Bone w="100%" h={8} />
        <div className="sk-hero-stats">
          <Bone h={48} r={14} />
          <Bone h={48} r={14} />
          <Bone h={48} r={14} />
        </div>
      </div>
      <div className="sk-grid">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card sk-card">
            <Bone w={38} h={38} r={12} />
            <Bone w="50%" h={12} />
            <Bone w="70%" h={20} />
          </div>
        ))}
      </div>
      <div className="card">
        <Bone w="100%" h={36} r={12} />
        <Rows />
      </div>
    </div>
  )
}

export function InsightsSkeleton() {
  return (
    <div className="skeleton-page" aria-hidden="true">
      <div className="sk-grid">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card sk-card">
            <Bone w="60%" h={11} />
            <Bone w="75%" h={22} />
          </div>
        ))}
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="card sk-chart">
          <Bone w="40%" h={16} />
          <div className="sk-bars">
            {[55, 80, 40, 95, 65, 75].map((h, j) => (
              <Bone key={j} w="100%" h={`${h}%`} r={6} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function ListSkeleton({ stats = 2 }) {
  return (
    <div className="skeleton-page" aria-hidden="true">
      {stats > 0 && (
        <div className="sk-grid two">
          {Array.from({ length: stats }).map((_, i) => (
            <div key={i} className="card sk-card">
              <Bone w="45%" h={11} />
              <Bone w="70%" h={22} />
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <Rows n={4} />
      </div>
    </div>
  )
}
