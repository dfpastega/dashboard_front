'use client'

/**
 * Revisão de uma campanha: tema, arte e textos, cada peça com a própria decisão.
 *
 * As quatro abas ficam montadas o tempo todo, para uma edição não salva sobreviver à
 * troca de aba.
 */

import { use, useCallback, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ArrowLeft, Check, ExternalLink, Loader2, Maximize2, RotateCcw, Save, Undo2, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import {
  BASE, CLASSE_CAMPANHA, CLASSE_PECA, PAGINA, ROTULO_CAMPANHA, ROTULO_CANAL, ROTULO_PECA,
  descreverEvento, formatarDataHora, formatarDia, mensagemErro,
  type Arte, type Campanha, type Canal, type ConteudoBlog, type ConteudoEmail, type ConteudoWhatsapp,
  type Evento, type Peca, type PecaArte, type PecaTexto,
} from '../_lib'
import { ImagemArte, PreviaBlog, PreviaEmail, PreviaWhatsapp } from '../_previas'

type Resposta = { message: string; campaign: Campanha }

/** Uma mudança na campanha. Devolve a campanha nova ou null, se falhou. */
type Executar = (pedido: () => Promise<{ data: Resposta }>, sucesso: string) => Promise<Campanha | null>

const CANAIS: Canal[] = ['art', 'whatsapp', 'email', 'blog']

export default function RevisaoCampanhaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [campanha, setCampanha] = useState<Campanha | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aba, setAba] = useState<Canal>('art')
  const [ocupado, setOcupado] = useState(false)
  const [arteId, setArteId] = useState<string | null>(null)
  const [reprovando, setReprovando] = useState<Peca | 'tema' | null>(null)

  useEffect(() => {
    api.get<{ campaign: Campanha }>(`${BASE}/campaigns/${id}`)
      .then(({ data }) => {
        setCampanha(data.campaign)
        const arte = data.campaign.pieces.find((p): p is PecaArte => p.channel === 'art')
        setArteId(arte?.content.selectedArtId ?? null)
      })
      .catch((e) => setErro(mensagemErro(e)))
  }, [id])

  const executar: Executar = useCallback(async (pedido, sucesso) => {
    setOcupado(true)
    try {
      const { data } = await pedido()
      setCampanha(data.campaign)
      toast.success(sucesso)
      return data.campaign
    } catch (e) {
      toast.error(mensagemErro(e))
      return null
    } finally {
      setOcupado(false)
    }
  }, [])

  if (erro) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-destructive">{erro}</p>
        <Button asChild variant="outline"><Link href={PAGINA}>Voltar às campanhas</Link></Button>
      </div>
    )
  }
  if (!campanha) return <Loader2 className="h-5 w-5 animate-spin" aria-label="Carregando" />

  const temaReprovado = campanha.status === 'theme_rejected'

  const decidir = (peca: Peca, corpo: object, sucesso: string) =>
    executar(() => api.post(`${BASE}/pieces/${peca.id}/decision`, { version: peca.version, ...corpo }), sucesso)

  const acoes = (peca: Peca) => ({
    semVolta: peca.revisionRound >= campanha.maxRevisionRounds,
    volta: campanha.events.find((e) => e.channel === peca.channel && e.action === 'resubmitted'),
    ocupado,
    bloqueada: temaReprovado,
    onReprovar: () => setReprovando(peca),
    onReabrir: () => { void decidir(peca, { type: 'reopen' }, 'Peça reaberta.') },
  })

  /** Grava o que está na tela, se mudou, e então aprova: ninguém aprova texto não salvo. */
  async function salvarEAprovar(peca: Peca, content: object, mudou: boolean) {
    let atual: Peca = peca
    if (mudou) {
      const nova = await executar(
        () => api.put(`${BASE}/pieces/${peca.id}`, { version: peca.version, content }), 'Alterações salvas.')
      const achada = nova?.pieces.find((p) => p.id === peca.id)
      if (!achada) return
      atual = achada
    }
    await decidir(atual, { type: 'approve' }, `${ROTULO_CANAL[peca.channel]}: aprovado.`)
  }

  async function confirmarReprovacao(motivo: string) {
    if (!reprovando) return
    const feito = reprovando === 'tema'
      ? await executar(() => api.post(`${BASE}/campaigns/${id}/reject-theme`, { reason: motivo }), 'Tema reprovado.')
      : await decidir(reprovando, { type: 'reject', reason: motivo }, 'Peça reprovada.')
    if (feito) setReprovando(null)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <div className="space-y-2">
        <Link href={PAGINA} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
          <ArrowLeft className="h-4 w-4" />Campanhas
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{campanha.title}</h1>
          <span className="text-muted-foreground">{campanha.partnerName}</span>
          <Badge variant="outline" className={CLASSE_CAMPANHA[campanha.status]}>{ROTULO_CAMPANHA[campanha.status]}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Envio proposto: {formatarDia(campanha.proposedSendDate)}. Aprovar aqui não envia nada a ninguém.
        </p>
      </div>

      <section className="grid gap-6 rounded-lg border p-5 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-3">
          <h2 className="font-semibold">Tema proposto pelos agentes</h2>
          <p className="text-lg leading-snug">{campanha.themeArgument}</p>
          {temaReprovado ? (
            <div className="space-y-3">
              <p className="text-sm text-destructive">Tema reprovado: {campanha.themeRejectionReason}</p>
              <Button variant="outline" size="sm" disabled={ocupado}
                onClick={() => { void executar(() => api.post(`${BASE}/campaigns/${id}/restore-theme`), 'Tema reaberto.') }}>
                <RotateCcw />Reabrir o tema
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" disabled={ocupado} onClick={() => setReprovando('tema')}>
              <X />Reprovar o tema
            </Button>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer">Dados usados e fontes ({campanha.facts.length})</summary>
            <ul className="mt-2 space-y-2">
              {campanha.facts.map((f) => (
                <li key={f.text}>
                  {f.text}{' '}
                  <a href={f.source} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                    Fonte<ExternalLink className="h-3 w-3" />
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </div>
        {campanha.warnings.length > 0 && (
          <div className="rounded-md bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
            <h3 className="mb-2 font-semibold">Resolver antes do envio</h3>
            <ul className="list-disc space-y-1 pl-4">{campanha.warnings.map((a) => <li key={a}>{a}</li>)}</ul>
          </div>
        )}
      </section>

      <div role="tablist" aria-label="Peças da campanha" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {CANAIS.map((canal) => {
          const peca = campanha.pieces.find((p) => p.channel === canal)
          if (!peca) return null
          return (
            <button key={canal} id={`aba-${canal}`} type="button" role="tab" aria-selected={aba === canal} aria-controls={`painel-${canal}`}
              onClick={() => setAba(canal)}
              className={cn('flex flex-col items-start gap-2 rounded-lg border p-3 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
                aba === canal ? 'border-foreground bg-accent' : 'hover:bg-accent')}>
              {ROTULO_CANAL[canal]}
              <Badge variant="outline" className={CLASSE_PECA[peca.status]}>{ROTULO_PECA[peca.status]}</Badge>
            </button>
          )
        })}
      </div>

      {campanha.pieces.map((peca) => (
        <div key={peca.id} id={`painel-${peca.channel}`} role="tabpanel" aria-labelledby={`aba-${peca.channel}`} hidden={aba !== peca.channel}>
          {peca.channel === 'art' ? (
            <PainelArte peca={peca} artes={campanha.arts} escolhida={arteId} onEscolher={setArteId}
              onAprovar={() => salvarEAprovar(peca, { selectedArtId: arteId }, arteId !== peca.content.selectedArtId)}
              {...acoes(peca)} />
          ) : (
            <PainelTexto peca={peca} arteId={arteId} campanhaId={campanha.id} parceiro={campanha.partnerName} visivel={aba === peca.channel}
              onSalvar={(content) => executar(
                () => api.put(`${BASE}/pieces/${peca.id}`, { version: peca.version, content }), 'Alterações salvas.')}
              onAprovar={(content, mudou) => salvarEAprovar(peca, content, mudou)}
              {...acoes(peca)} />
          )}
        </div>
      ))}

      <details className="rounded-lg border p-4 text-sm">
        <summary className="cursor-pointer font-medium">Histórico</summary>
        <ul className="mt-3 space-y-2">
          {campanha.events.map((e) => (
            <li key={e.id}>
              <span className="text-muted-foreground">{formatarDataHora(e.createdAt)}</span>{' '}
              {e.actorName ?? 'Alguém'} {descreverEvento(e)}
              {e.detail.reason && <span className="text-muted-foreground">. Motivo: {e.detail.reason}</span>}
              {e.detail.note && <span className="text-muted-foreground">. O que mudou: {e.detail.note}</span>}
            </li>
          ))}
        </ul>
      </details>

      {reprovando && (
        <DialogoReprovar titulo={reprovando === 'tema' ? 'Reprovar o tema' : `Reprovar: ${ROTULO_CANAL[reprovando.channel]}`}
          ajuda={reprovando === 'tema'
            ? 'A campanha inteira para aqui. Diga o que não funciona no tema.'
            : 'Diga o que precisa mudar. O motivo fica registrado para os agentes refazerem a peça.'}
          ocupado={ocupado} onFechar={() => setReprovando(null)} onConfirmar={confirmarReprovacao} />
      )}
    </div>
  )
}

interface Acoes {
  ocupado: boolean
  /** A peça já voltou o máximo de vezes: os agentes não refazem mais. */
  semVolta: boolean
  volta: Evento | undefined
  bloqueada: boolean
  onReprovar: () => void
  onReabrir: () => void
}

/** Decisão já tomada: mostra quem decidiu e permite reabrir. */
function Decidida({ peca, ocupado, bloqueada, semVolta, onReabrir }: { peca: Peca } & Omit<Acoes, 'onReprovar' | 'volta'>) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 rounded-md border p-4 text-sm', CLASSE_PECA[peca.status])}>
      <div>
        <p className="font-medium">
          {ROTULO_PECA[peca.status]} por {peca.decidedByName ?? 'alguém'}
          {peca.decidedAt && ` em ${formatarDataHora(peca.decidedAt)}`}
        </p>
        {peca.rejectionReason && <p>Motivo: {peca.rejectionReason}</p>}
        {peca.status === 'rejected' && (
          <p>{semVolta
            ? 'Os agentes já refizeram esta peça duas vezes. Reabra para ajustar aqui no painel.'
            : 'Aguardando os agentes refazerem.'}</p>
        )}
      </div>
      <Button size="sm" variant="outline" className="text-foreground" disabled={ocupado || bloqueada} onClick={onReabrir}>
        <RotateCcw />Reabrir
      </Button>
    </div>
  )
}

/** Peça que voltou dos agentes: o que foi pedido, o que mudou e como era antes. */
function Refeita({ peca, volta, children }: { peca: Peca; volta: Evento | undefined; children?: ReactNode }) {
  if (!peca.revisionRound) return null
  return (
    <div className="space-y-2 rounded-md border bg-muted/50 p-4 text-sm">
      <p className="font-medium">Refeita pelos agentes ({peca.revisionRound}ª volta)</p>
      {volta?.detail.rejectedFor && <p>Pedido: {volta.detail.rejectedFor}</p>}
      <p>O que mudou: {peca.agentNote}</p>
      <details>
        <summary className="cursor-pointer">Ver como era antes</summary>
        <div className="mt-3">{children}</div>
      </details>
    </div>
  )
}

function PainelArte({ peca, artes: todas, escolhida, onEscolher, onAprovar, ...acoes }: {
  peca: PecaArte
  artes: Arte[]
  escolhida: string | null
  onEscolher: (id: string) => void
  onAprovar: () => void
} & Acoes) {
  const [ampliada, setAmpliada] = useState<Arte | null>(null)
  const artes = todas.filter((a) => a.round === peca.revisionRound)
  const anteriores = todas.filter((a) => a.round === peca.revisionRound - 1)
  const aberta = peca.status === 'pending' && !acoes.bloqueada

  return (
    <div className="space-y-5">
      <Refeita peca={peca} volta={acoes.volta}>
        <div className="grid gap-4 sm:grid-cols-3">
          {anteriores.map((a) => (
            <figure key={a.id} className="space-y-1">
              <ImagemArte id={a.id} alt={`${a.label}: ${a.description}`} className="aspect-square w-full rounded-md" />
              <figcaption>{a.label}</figcaption>
            </figure>
          ))}
        </div>
      </Refeita>
      <fieldset className="space-y-4">
        <legend className="mb-3 text-sm">Escolha uma arte. Ela aparece na mensagem e no e-mail.</legend>
        <div className="grid gap-5 sm:grid-cols-3">
          {artes.map((arte) => (
            <div key={arte.id} className="space-y-2">
              <label className={cn('block overflow-hidden rounded-lg border-4 has-focus-visible:ring-2 has-focus-visible:ring-ring',
                aberta && 'cursor-pointer', escolhida === arte.id ? 'border-foreground' : 'border-transparent')}>
                <ImagemArte id={arte.id} alt={`${arte.label}: ${arte.description}`} className="aspect-square w-full" />
                <span className="flex items-center gap-2 p-2 text-sm font-medium">
                  <input type="radio" name="arte" disabled={!aberta || acoes.ocupado} className="accent-foreground" checked={escolhida === arte.id} onChange={() => onEscolher(arte.id)} />
                  {arte.label}
                </span>
              </label>
              <div className="flex items-start justify-between gap-2 px-2 text-sm text-muted-foreground">
                {arte.description}
                <button type="button" className="inline-flex shrink-0 items-center gap-1 underline" onClick={() => setAmpliada(arte)}>
                  <Maximize2 className="h-3 w-3" />Ampliar
                </button>
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      {peca.status === 'pending' ? (
        <div className="flex flex-wrap gap-3">
          <Button disabled={!aberta || acoes.ocupado || !escolhida} onClick={onAprovar}><Check />Aprovar a arte escolhida</Button>
          <Button variant="outline" disabled={!aberta || acoes.ocupado} onClick={acoes.onReprovar}><X />{artes.length > 1 ? 'Reprovar todas' : 'Reprovar'}</Button>
        </div>
      ) : <Decidida peca={peca} {...acoes} />}

      <Dialog open={!!ampliada} onOpenChange={(v) => { if (!v) setAmpliada(null) }}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{ampliada?.label}</DialogTitle>
            <DialogDescription>{ampliada?.description}</DialogDescription>
          </DialogHeader>
          {ampliada && <ImagemArte id={ampliada.id} alt={ampliada.description} className="max-h-[75dvh] w-full object-contain" />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

type ConteudoTexto = ConteudoWhatsapp | ConteudoEmail | ConteudoBlog

const CAMPOS: Record<'whatsapp' | 'email' | 'blog', { nome: string; rotulo: string; linhas?: number; ajuda?: string }[]> = {
  whatsapp: [{ nome: 'text', rotulo: 'Mensagem', linhas: 16, ajuda: 'Até 1.024 caracteres, o limite da legenda de imagem. Para negrito, use *asteriscos*.' }],
  email: [
    { nome: 'subject', rotulo: 'Assunto' },
    { nome: 'preheader', rotulo: 'Resumo ao lado do assunto' },
    { nome: 'title', rotulo: 'Título' },
    { nome: 'body', rotulo: 'Texto', linhas: 18, ajuda: 'Deixe uma linha em branco entre parágrafos. Para negrito, use **dois asteriscos**.' },
    { nome: 'highlight', rotulo: 'Destaque em amarelo', ajuda: 'Aparece antes do botão. Deixe vazio para não usar.' },
    { nome: 'buttonText', rotulo: 'Texto do botão' },
    { nome: 'buttonUrl', rotulo: 'Link do botão' },
    { nome: 'signature', rotulo: 'Assinatura' },
  ],
  blog: [
    { nome: 'title', rotulo: 'Título' },
    { nome: 'subtitle', rotulo: 'Linha de apoio' },
    { nome: 'body', rotulo: 'Texto', linhas: 30, ajuda: 'Use ## para subtítulo, - para lista e **dois asteriscos** para negrito.' },
  ],
}

function PainelTexto({ peca, arteId, campanhaId, parceiro, visivel, onSalvar, onAprovar, ...acoes }: {
  peca: PecaTexto
  arteId: string | null
  campanhaId: string
  parceiro: string
  visivel: boolean
  onSalvar: (content: ConteudoTexto) => void
  onAprovar: (content: ConteudoTexto, mudou: boolean) => void
} & Acoes) {
  const [rascunho, setRascunho] = useState<ConteudoTexto>(peca.content)
  // O servidor apara espaços ao salvar: cada versão nova da peça vira o ponto de partida.
  const [versao, setVersao] = useState(peca.version)
  if (versao !== peca.version) {
    setVersao(peca.version)
    setRascunho(peca.content)
  }

  const campos = CAMPOS[peca.channel]
  const valores = rascunho as unknown as Record<string, string>
  const difere = (outro: ConteudoTexto) =>
    campos.some((c) => valores[c.nome] !== (outro as unknown as Record<string, string>)[c.nome])
  const mudou = difere(peca.content)
  const aberta = peca.status === 'pending' && !acoes.bloqueada

  useEffect(() => {
    if (!mudou) return
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [mudou])

  return (
    <div className="space-y-5">
      <Refeita peca={peca} volta={acoes.volta}>
        <dl className="space-y-3">
          {campos.map(({ nome, rotulo }) => (
            <div key={nome}>
              <dt className="text-muted-foreground">{rotulo}</dt>
              <dd className="whitespace-pre-wrap">{String(acoes.volta?.detail.before?.[nome] ?? '')}</dd>
            </div>
          ))}
        </dl>
      </Refeita>
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <fieldset disabled={!aberta || acoes.ocupado} className="min-w-0 space-y-4">
          {campos.map(({ nome, rotulo, linhas, ajuda }) => {
            const campo = {
              id: `${peca.channel}-${nome}`,
              value: valores[nome],
              'aria-describedby': ajuda ? `${peca.channel}-${nome}-ajuda` : undefined,
              onChange: (e: { target: { value: string } }) =>
                setRascunho({ ...valores, [nome]: e.target.value } as unknown as ConteudoTexto),
            }
            return (
              <div key={nome} className="space-y-1.5">
                <Label htmlFor={campo.id}>{rotulo}</Label>
                {linhas ? <Textarea rows={linhas} className="field-sizing-fixed" {...campo} /> : <Input {...campo} />}
                {ajuda && <p id={`${campo.id}-ajuda`} className="text-xs text-muted-foreground">{ajuda}</p>}
              </div>
            )
          })}
          {aberta && difere(peca.originalContent) && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setRascunho(peca.originalContent)}>
              <Undo2 />Voltar ao texto dos agentes
            </Button>
          )}
        </fieldset>

        <Moldura>
          {peca.channel === 'whatsapp' && <PreviaWhatsapp texto={(rascunho as ConteudoWhatsapp).text} arteId={arteId} parceiro={parceiro} visivel={visivel} />}
          {peca.channel === 'email' && <PreviaEmail email={rascunho as ConteudoEmail} arteId={arteId} campanhaId={campanhaId} />}
          {peca.channel === 'blog' && <PreviaBlog blog={rascunho as ConteudoBlog} />}
        </Moldura>
      </div>

      {peca.status === 'pending' ? (
        <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t bg-background py-4">
          <Button disabled={!aberta || acoes.ocupado} onClick={() => onAprovar(rascunho, mudou)}>
            <Check />{mudou ? 'Salvar e aprovar' : 'Aprovar'}
          </Button>
          <Button variant="outline" disabled={!aberta || acoes.ocupado || !mudou} onClick={() => onSalvar(rascunho)}><Save />Salvar</Button>
          <Button variant="outline" disabled={!aberta || acoes.ocupado || mudou} onClick={acoes.onReprovar}><X />Reprovar</Button>
          {mudou && <span className="text-sm text-muted-foreground">Há alterações não salvas.</span>}
        </div>
      ) : <Decidida peca={peca} {...acoes} />}
    </div>
  )
}

function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="text-sm font-medium">Prévia</p>
      {children}
    </div>
  )
}

function DialogoReprovar({ titulo, ajuda, ocupado, onFechar, onConfirmar }: {
  titulo: string
  ajuda: string
  ocupado: boolean
  onFechar: () => void
  onConfirmar: (motivo: string) => void
}) {
  const [motivo, setMotivo] = useState('')
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onFechar() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{ajuda}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="motivo">Motivo</Label>
          <Textarea id="motivo" rows={4} maxLength={2000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button variant="destructive" disabled={ocupado || motivo.trim().length < 5} onClick={() => onConfirmar(motivo.trim())}>Reprovar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
