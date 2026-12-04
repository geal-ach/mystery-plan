/** 도구 단의 배관·덕트 아이콘. 도면의 모양대로 배관에만 중심선이 있다. */
function ConduitIcon({ center }: { center: boolean }) {
  return (
    <svg
      className="lucide"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {center ? (
        <>
          <path d="M3 6h18M3 18h18" />
          <path d="M3 12h7M14 12h.01M18 12h3" />
        </>
      ) : (
        <rect x="3" y="6" width="18" height="12" />
      )}
    </svg>
  )
}

export const PipeIcon = () => <ConduitIcon center />
export const DuctIcon = () => <ConduitIcon center={false} />
