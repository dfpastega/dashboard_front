/**
 * Tipos e helpers da Aprovação de Marketing. Espelham `/api/marketing/*` no backend.
 */
import axios from 'axios'

export const BASE = '/api/marketing'
export const PAGINA = '/dashboard/admin/marketing'

export type Canal = 'art' | 'whatsapp' | 'email' | 'blog'
export type StatusPeca = 'pending' | 'approved' | 'rejected'
export type StatusCampanha = 'pending' | 'changes_requested' | 'approved' | 'theme_rejected'

export interface ConteudoArte { selectedArtId: string | null }
export interface ConteudoWhatsapp { text: string }
export interface ConteudoEmail {
  subject: string
  preheader: string
  title: string
  body: string
  highlight: string
  buttonText: string
  buttonUrl: string
  signature: string
}
export interface ConteudoBlog { title: string; subtitle: string; body: string }

interface PecaBase<C extends Canal, T> {
  id: string
  channel: C
  content: T
  originalContent: T
  status: StatusPeca
  rejectionReason: string | null
  decidedByName: string | null
  decidedAt: string | null
  version: number
  revisionRound: number
  agentNote: string | null
}

export type PecaArte = PecaBase<'art', ConteudoArte>
export type PecaTexto =
  | PecaBase<'whatsapp', ConteudoWhatsapp>
  | PecaBase<'email', ConteudoEmail>
  | PecaBase<'blog', ConteudoBlog>
export type Peca = PecaArte | PecaTexto

export interface Arte { id: string; label: string; description: string; round: number }

export interface Evento {
  id: string
  channel: Canal | null
  action: string
  detail: { reason?: string; note?: string; rejectedFor?: string; before?: Record<string, unknown> }
  actorName: string | null
  createdAt: string
}

export interface Campanha {
  id: string
  title: string
  partnerName: string
  themeArgument: string
  facts: { text: string; source: string }[]
  warnings: string[]
  proposedSendDate: string | null
  themeRejectionReason: string | null
  status: StatusCampanha
  arts: Arte[]
  maxRevisionRounds: number
  pieces: Peca[]
  events: Evento[]
}

export interface CampanhaResumo {
  id: string
  title: string
  partnerName: string
  proposedSendDate: string | null
  createdAt: string
  status: StatusCampanha
  pieces: { channel: Canal; status: StatusPeca }[]
}

export const ROTULO_CANAL: Record<Canal, string> = {
  art: 'Arte', whatsapp: 'WhatsApp', email: 'E-mail', blog: 'Post do blog',
}

export const ROTULO_PECA: Record<StatusPeca, string> = {
  pending: 'Aguardando', approved: 'Aprovada', rejected: 'Reprovada',
}

export const ROTULO_CAMPANHA: Record<StatusCampanha, string> = {
  pending: 'Aguardando aprovação',
  changes_requested: 'Com peça reprovada',
  approved: 'Aprovada',
  theme_rejected: 'Tema reprovado',
}

const VERDE = 'border-green-300 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/40 dark:text-green-300'
const VERMELHO = 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
const AMBAR = 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'

export const CLASSE_PECA: Record<StatusPeca, string> = {
  pending: AMBAR, approved: VERDE, rejected: VERMELHO,
}

export const CLASSE_CAMPANHA: Record<StatusCampanha, string> = {
  pending: AMBAR, changes_requested: VERMELHO, approved: VERDE, theme_rejected: VERMELHO,
}

const ROTULO_ACAO: Record<string, string> = {
  imported: 'enviou a campanha',
  notified: 'avisou os revisores por e-mail',
  notify_failed: 'não conseguiu avisar os revisores por e-mail',
  edited: 'editou',
  approved: 'aprovou',
  rejected: 'reprovou',
  reopened: 'reabriu',
  resubmitted: 'devolveram refeita',
  theme_rejected: 'reprovou o tema',
  theme_restored: 'reabriu o tema',
}

export function descreverEvento(e: Evento): string {
  const acao = ROTULO_ACAO[e.action] ?? e.action
  return e.channel ? `${acao}: ${ROTULO_CANAL[e.channel]}` : acao
}

/** Datas sem hora vêm como AAAA-MM-DD; `new Date` as leria em UTC e voltaria um dia. */
export function formatarDia(iso: string | null): string {
  if (!iso) return 'sem data'
  const [ano, mes, dia] = iso.slice(0, 10).split('-')
  return `${dia}/${mes}/${ano}`
}

export function formatarDataHora(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export function urlArte(id: string): string {
  return `${process.env.NEXT_PUBLIC_API_URL}${BASE}/arts/${id}`
}

export function mensagemErro(e: unknown): string {
  if (axios.isAxiosError(e)) {
    const d = e.response?.data as { error?: string; details?: { message: string }[] } | undefined
    if (d?.details?.length) return d.details.map((x) => x.message).join('. ')
    if (d?.error) return d.error
  }
  return 'Não foi possível concluir. Tente de novo.'
}
