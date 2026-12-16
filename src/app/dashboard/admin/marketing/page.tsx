'use client'

/** Aprovação de Marketing: campanhas preparadas pelos agentes, à espera de decisão. */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import {
  BASE, CLASSE_CAMPANHA, CLASSE_PECA, PAGINA, ROTULO_CAMPANHA, ROTULO_CANAL, ROTULO_PECA,
  formatarDia, mensagemErro, type CampanhaResumo,
} from './_lib'

export default function AprovacaoMarketingPage() {
  const [campanhas, setCampanhas] = useState<CampanhaResumo[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    api.get<{ campaigns: CampanhaResumo[] }>(`${BASE}/campaigns`)
      .then(({ data }) => { setCampanhas(data.campaigns); setErro(null) })
      .catch((e) => setErro(mensagemErro(e)))
  }, [tentativa])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Aprovação de Marketing</h1>
        <p className="text-sm text-muted-foreground">
          Campanhas preparadas pelos agentes. Aprovar aqui não envia nada a ninguém.
        </p>
      </div>

      {erro && (
        <div className="flex items-center gap-3 text-sm">
          <span className="text-destructive">{erro}</span>
          <Button size="sm" variant="outline" onClick={() => setTentativa((n) => n + 1)}>Tentar de novo</Button>
        </div>
      )}
      {!campanhas && !erro && <Loader2 className="h-5 w-5 animate-spin" aria-label="Carregando" />}
      {campanhas?.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhuma campanha chegou para aprovação ainda.</p>
      )}

      {campanhas && campanhas.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {campanhas.map((c) => (
            <li key={c.id}>
              <Link href={`${PAGINA}/${c.id}`} className="flex items-center gap-4 p-4 hover:bg-accent">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">{c.title}</span>
                    <span className="text-sm text-muted-foreground">{c.partnerName}</span>
                    <Badge variant="outline" className={CLASSE_CAMPANHA[c.status]}>{ROTULO_CAMPANHA[c.status]}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {c.pieces.map((p) => (
                      <Badge key={p.channel} variant="outline" className={CLASSE_PECA[p.status]}>
                        {ROTULO_CANAL[p.channel]}: {ROTULO_PECA[p.status].toLowerCase()}
                      </Badge>
                    ))}
                  </div>
                </div>
                <span className="hidden text-sm text-muted-foreground sm:block">
                  Envio proposto: {formatarDia(c.proposedSendDate)}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
