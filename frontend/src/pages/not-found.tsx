import { Link } from 'react-router-dom'
import { ArrowLeft, Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="font-mono text-[68px] leading-none font-semibold tracking-[-0.06em] text-foreground/15">404</p>
      <div className="surface-inset mt-2 flex size-14 items-center justify-center rounded-2xl text-muted-foreground">
        <Compass className="size-6" />
      </div>
      <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.035em]">页面走丢了</h1>
      <p className="mt-2 max-w-sm text-[13.5px] leading-relaxed text-muted-foreground">
        这个地址没有对应的榜单或模型。回到总览，或者直接用 ⌘K 搜索你想看的内容。
      </p>
      <Button asChild className="mt-6">
        <Link to="/">
          <ArrowLeft />
          回到总览
        </Link>
      </Button>
    </div>
  )
}
