import { Plus } from 'lucide-react'
import { PactList } from '../../components/PactParts'
import { RetryPanel } from '../../components/RetryPanel'
import { PanelSkeleton } from '../../components/Skeleton'
import { Button, PageHeader } from '../../components/ui'
import type { PactItem } from '../../data/pacts'
import { useApiData } from '../../lib/useApiData'

export function MyPacts() {
  const { data, error, refresh } = useApiData<PactItem[]>('/pacts')
  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 sm:py-10 lg:px-12 2xl:px-16">
      <PageHeader
        title="Goal Pacts"
        intro="Your goals, with regular check-ins by email until the deadline."
        actions={
          <Button to="/pacts/new">
            <Plus size={18} /> Start a Goal Pact
          </Button>
        }
      />
      {data ? <PactList list={data} /> : error ? <RetryPanel onRetry={refresh} /> : <PanelSkeleton rows={4} />}
    </div>
  )
}
