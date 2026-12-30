'use client'

/**
 * Painel de Gestão — a primeira tela do grupo Pedagógico, e a página inicial do
 * super admin.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * A TELA É DE PERÍODO, NÃO DE ACUMULADO
 *
 * Todo card responde "quanto aconteceu entre as duas datas". Um painel de gestão
 * que mistura período com acumulado é o pior dos mundos: o número grande não se
 * move de um mês para o outro, porque é histórico, e ninguém percebe que ele
 * parou. "Todo o histórico" continua a um clique de distância, para quem quer o
 * acumulado de propósito.
 *
 * Duas decisões que valem explicação:
 *
 * 1. Sem biblioteca de gráfico. A série é desenhada com divs e altura
 *    proporcional — o projeto não tem recharts, e trazer uma dependência de
 *    gráfico para uma barra por dia não se paga.
 *
 * 2. O tamanho do balde da série vem do backend, não daqui. Quem sabe quantos
 *    dias a janela tem é quem a resolveu — e em "todo o histórico" o `de` nem
 *    existe no frontend, é o banco que diz onde o dado começa.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Ticket,
  Users,
  UsersRound,
  BookOpenCheck,
  Award,
  FileText,
  MapPin,
  CalendarClock,
  Lightbulb,
  TrendingUp,
  RefreshCw,
  Loader2,
  AlertTriangle,
  ChevronRight,
  ChevronDown,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

/* ─────────────────────────── Tipos da resposta ─────────────────────────── */

interface Renovacao {
  contractId: number
  contratante: string
  tipo: string
  terminaEm: string
  diasAteOTermino: number
  janelaDeAviso: boolean
  vagasContratadas: number
  vagasUsadas: number
  adesao: number | null
  alunos: number
  alunosAtivosNoPeriodo: number
  formandos: number
}

interface Gestao {
  geradoEm: string
  periodo: { de: string; ate: string; dias: number; tudo: boolean }
  recorte: { tipo: string; vigencia: string }
  vagas: {
    novas: number
    contratos: number
    usadas: number
    emAfinidade: number
    contratosAfinidade: number
    elegiveisListados: number
  }
  alcance: {
    pessoas: number
    alunos: number
    novos: number
    conversaram: number
    comAtividade: number
    concluiramAula: number
    elegiveisAfinidade: number
    baseTotal: number
  }
  usuarios: { total: number; comAtividade: number }
  aulas: { total: number; curso: number; preview: number; alunos: number }
  formados: { alunos: number; eventos: number }
  contratos: {
    iniciados: number
    b2b: number
    b2c: number
    vigentesNoFim: number
    carteiraAtiva: number
    foraDaConta: number
  }
  presenca: Array<{ uf: string; alunos: number; ddds: string[] }>
  evolucao: {
    granularidade: 'dia' | 'semana' | 'mes'
    serie: Array<{ inicio: string; aulas: number; alunos: number }>
  }
  renovacoes: Renovacao[]
  insights: Array<{ tipo: string; titulo: string; detalhe: string; href?: string }>
}

/** Uma linha de GET /api/pedagogico/formandos. */
interface Formando {
  studentId: number
  nome: string
  contrato: {
    contractId: number
    contratante: string
    tipo: string
    /** Balde interno ou teste: existe como contrato, mas não é cliente. */
    foraDaConta: boolean
  } | null
  formouEm: string
  diplomas: number
  /** Último áudio que o aluno mandou. Pode faltar — a tela diz quando falta. */
  audio: { url: string; em: string | null } | null
}

/** Uma linha de GET /api/pedagogico/contratos. */
interface ContratoDetalhe {
  contractId: number
  contratante: string
  tipo: string
  modelo: 'afinidade' | 'licenca'
  vagasContratadas: number
  vagasUsadas: number
  adesao: number | null
  alunos: number
  elegiveis: number
  inicio: string | null
  fim: string | null
  vigente: boolean
}

/* ───────────────────────────── Constantes ──────────────────────────────── */

const PERIODOS = [
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '365', label: 'Últimos 12 meses' },
  { value: 'personalizado', label: 'Período personalizado…' },
  { value: 'tudo', label: 'Todo o histórico' },
]

const TIPOS = [
  { value: 'todos', label: 'Todos os contratos' },
  { value: 'b2b', label: 'Só B2B' },
  { value: 'b2c', label: 'Só B2C' },
]

const VIGENCIAS = [
  { value: 'ativos', label: 'Só contratos abertos no período' },
  { value: 'todos', label: 'Abertos e encerrados' },
]

/**
 * Rótulo do selo de insight.
 *
 * O backend manda o valor de máquina (`comercial` / `pedagogico`, sem acento,
 * porque é chave e não texto). Renderizar o valor cru com `capitalize` punha
 * "Pedagogico" na tela — e o grupo do menu se chama "Pedagógico".
 *
 * Cada eixo tem a sua cor da Storm, e a razão é de leitura, não de enfeite: os
 * dois tipos aparecem na mesma grade, lado a lado, e a cor deixa separar "isto é
 * de vendas" de "isto é de aprendizagem" antes de ler.
 */
const ROTULO_INSIGHT: Record<string, { rotulo: string; selo: string; icone: string; borda: string }> = {
  comercial: {
    rotulo: 'Comercial',
    selo: 'border-storm-amarelo-texto/40 text-storm-amarelo-texto',
    icone: 'text-storm-amarelo-texto',
    borda: 'border-storm-amarelo-texto/30',
  },
  pedagogico: {
    rotulo: 'Pedagógico',
    selo: 'border-storm-magenta-texto/40 text-storm-magenta-texto',
    icone: 'text-storm-magenta-texto',
    borda: 'border-storm-magenta-texto/30',
  },
}

const numero = new Intl.NumberFormat('pt-BR')

/* ─────────────────────────────── Ajudas ────────────────────────────────── */

function diaISO(offsetDias: number): string {
  const d = new Date()
  d.setDate(d.getDate() - offsetDias)
  return d.toISOString().slice(0, 10)
}

function dataCurta(iso: string): string {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

/**
 * "2026-12-15T01:13:28" → "15/12/2026 01:13".
 *
 * Fatiado na mão, sem `new Date()`, de propósito: o backend já converteu para o
 * horário de São Paulo e mandou SEM fuso. `new Date()` leria essa string como
 * horário local do navegador e, em quem estiver fora do Brasil, deslocaria a
 * hora de novo — mostrando um horário que não é nem o do aluno nem o do leitor.
 */
function dataHora(iso: string | null): string {
  if (!iso) return '—'
  const [data, hora] = iso.split('T')
  return `${dataCurta(data)}${hora ? ` ${hora.slice(0, 5)}` : ''}`
}

/** Rótulo de um balde da série, conforme o tamanho que o backend escolheu. */
function rotuloBalde(inicio: string, gran: 'dia' | 'semana' | 'mes'): string {
  const [ano, mes, dia] = inicio.split('-')
  if (gran === 'mes') return `${mes}/${ano}`
  if (gran === 'semana') return `semana de ${dia}/${mes}`
  return `${dia}/${mes}/${ano}`
}

const NOME_GRANULARIDADE = { dia: 'dia', semana: 'semana', mes: 'mês' } as const

/** Os parâmetros de período que vão para a API, a partir do que está na tela. */
function paramsPeriodo(periodo: string, de: string, ate: string): Record<string, string> {
  if (periodo === 'tudo') return { tudo: '1' }
  if (periodo === 'personalizado') return { de, ate }
  const n = parseInt(periodo, 10)
  /*
    `n - 1` e não `n`: o backend trata `ate` como inclusivo, então "últimos 30
    dias" com `de = hoje - 30` devolveria 31 dias contando as duas pontas. Hoje
    conta como um dos 30.
  */
  return { de: diaISO(n - 1), ate: diaISO(0) }
}

/* ──────────────────────────── Componentes ──────────────────────────────── */

/**
 * Um indicador do bloco "O que aconteceu no período".
 *
 * Com `aoAbrir`, o card inteiro vira alvo de clique — é o que o gestor tenta
 * fazer antes de procurar um botão. O clique mora num `<button>` esticado por
 * cima do card, e não num `onClick` na `<Card>`, por um motivo concreto: um
 * `div` clicável não recebe foco pelo teclado, não dispara com Enter nem com
 * espaço, e não é anunciado como botão. O `<button>` resolve os três de graça.
 */
function Indicador({
  icone: Icone,
  titulo,
  valor,
  detalhe,
  aoAbrir,
  rotuloAcao,
}: {
  icone: React.ComponentType<{ className?: string }>
  titulo: string
  valor: string
  detalhe?: React.ReactNode
  aoAbrir?: () => void
  rotuloAcao?: string
}) {
  return (
    // O filete ciano do topo mora em `.cartao-numero`, no globals.css.
    <Card
      className={cn(
        'cartao-numero',
        aoAbrir &&
          // `focus-within` e não `focus-visible`: quem recebe o foco é o botão
          // esticado por cima, mas o anel precisa aparecer em volta do card.
          'relative transition-[box-shadow,border-color] hover:border-storm-ciano-texto/50 hover:shadow-md focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2'
      )}
    >
      <CardHeader className="pb-2">
        <CardDescription className="flex items-center gap-2">
          <Icone className="cartao-numero-icone h-4 w-4 shrink-0" />
          <span>{titulo}</span>
          {aoAbrir && (
            <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
          )}
        </CardDescription>
        {/* tabular-nums para os números não "dançarem" ao atualizar. */}
        <CardTitle className="text-3xl tabular-nums">{valor}</CardTitle>
      </CardHeader>
      {(detalhe || aoAbrir) && (
        <CardContent className="pt-0 text-xs leading-relaxed text-muted-foreground">
          {detalhe}
          {aoAbrir && rotuloAcao && (
            <span className="mt-2 block font-medium text-storm-ciano-texto">{rotuloAcao}</span>
          )}
        </CardContent>
      )}
      {aoAbrir && (
        <button
          type="button"
          onClick={aoAbrir}
          className="absolute inset-0 cursor-pointer rounded-xl outline-none"
        >
          <span className="sr-only">{rotuloAcao ?? `Ver o detalhe de ${titulo}`}</span>
        </button>
      )}
    </Card>
  )
}

/** Uma pessoa formada, com o contrato e o áudio que ela mandou. */
function LinhaFormando({ f }: { f: Formando }) {
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{f.nome}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {f.contrato ? (
            <>
              <span className="truncate">{f.contrato.contratante}</span>
              <Badge variant="outline" className="uppercase">
                {f.contrato.tipo}
              </Badge>
              {/* Dizer na linha que o "contrato" é balde interno evita que a
                  lista pareça carteira de cliente maior do que é. */}
              {f.contrato.foraDaConta && (
                <Badge
                  variant="outline"
                  className="border-storm-amarelo-texto/40 text-storm-amarelo-texto"
                >
                  fora da conta de contratos
                </Badge>
              )}
            </>
          ) : (
            <span className="italic">sem contrato vinculado</span>
          )}
          <span className="tabular-nums">· concluiu em {dataHora(f.formouEm)}</span>
          {f.diplomas > 1 && <span>· {f.diplomas} conclusões no período</span>}
        </p>
      </div>

      <div className="shrink-0 sm:w-[260px]">
        {f.audio ? (
          <>
            {/*
              `preload="none"`: com dezenas de formandos abertos de uma vez,
              qualquer outro valor começaria dezenas de downloads de áudio ao
              abrir o modal.
            */}
            <audio
              controls
              preload="none"
              src={f.audio.url}
              className="h-9 w-full"
              aria-label={`Último áudio de ${f.nome}`}
            />
            <p className="mt-0.5 flex items-center gap-1 text-[10px] tabular-nums text-muted-foreground">
              <Volume2 className="h-3 w-3 shrink-0" />
              enviado em {dataHora(f.audio.em)}
              {' · '}
              {/* O áudio é .ogg/opus. Chrome e Firefox tocam direto; em Safari
                  antigo o player fica mudo, e aí o link é a saída. */}
              <a
                href={f.audio.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                abrir
              </a>
            </p>
          </>
        ) : (
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <VolumeX className="h-3.5 w-3.5 shrink-0" />
            nenhum áudio recebido
          </p>
        )}
      </div>
    </li>
  )
}

/** Um contratante, com o modelo comercial e o uso das vagas. */
function LinhaContrato({ c }: { c: ContratoDetalhe }) {
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{c.contratante}</p>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span className="tabular-nums">#{c.contractId}</span>
          <Badge variant="outline" className="uppercase">
            {c.tipo}
          </Badge>
          <Badge
            variant="outline"
            className={cn(
              c.modelo === 'afinidade' &&
                'border-storm-magenta-texto/40 text-storm-magenta-texto'
            )}
          >
            {c.modelo === 'afinidade' ? 'afinidade' : 'licença'}
          </Badge>
          {c.vigente ? (
            <Badge variant="outline" className="border-storm-ciano-texto/40 text-storm-ciano-texto">
              vigente
            </Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground">
              encerrado
            </Badge>
          )}
          <span className="tabular-nums">
            {c.inicio ? `· ${dataCurta(c.inicio)}` : ''}
            {c.fim ? ` a ${dataCurta(c.fim)}` : ''}
          </span>
        </p>
      </div>

      <div className="shrink-0 text-xs tabular-nums sm:w-[190px] sm:text-right">
        <p className="text-sm font-medium">
          {numero.format(c.vagasContratadas)} vaga(s)
          {c.adesao !== null && (
            <span className="ml-1 font-normal text-muted-foreground">· {c.adesao}% usadas</span>
          )}
        </p>
        <p className="text-muted-foreground">
          {numero.format(c.vagasUsadas)} usada(s) · {numero.format(c.alunos)} aluno(s)
          {c.modelo === 'afinidade' && <> · {numero.format(c.elegiveis)} elegíveis</>}
        </p>
      </div>
    </li>
  )
}

/* ─────────────────────────────── Página ────────────────────────────────── */

export default function PainelGestaoPage() {
  const router = useRouter()
  const [dados, setDados] = useState<Gestao | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  /* ── Recortes ──

     A tela abre em TODO O HISTÓRICO e TODOS OS CONTRATOS, por decisão de
     produto. Vale saber o que isso custa, porque não é de graça: a janela
     inteira são ~670 dias e a consulta leva na casa dos 2s a frio contra o
     RDS (~0,7s quente). Era aceitável trocar por um painel que abre vazio —
     os recortes estreitos frequentemente não têm o que mostrar, e um gestor
     que abre a tela e vê zeros conclui que ela quebrou.

     Os padrões do backend continuam outros ('todos' no tipo, 30 dias na
     janela): quem define a abertura é a tela, não a API. */
  const [periodo, setPeriodo] = useState('tudo')
  const [de, setDe] = useState(diaISO(29))
  const [ate, setAte] = useState(diaISO(0))
  const [tipo, setTipo] = useState('todos')
  const [vigencia, setVigencia] = useState('todos')

  /* ── O detalhe que abre a partir dos cards ──
     Carregado só quando o modal abre: são duas consultas a mais, e a maioria
     das visitas ao painel nunca abre nenhuma das duas. */
  const [detalhe, setDetalhe] = useState<'formandos' | 'contratos' | null>(null)
  const [formandos, setFormandos] = useState<Formando[] | null>(null)
  const [contratosLista, setContratosLista] = useState<{
    iniciados: ContratoDetalhe[]
    jaVigentes: ContratoDetalhe[]
    foraDaConta: ContratoDetalhe[]
  } | null>(null)
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false)
  const [erroDetalhe, setErroDetalhe] = useState('')

  /** Presença: 12 UFs fechada, as 27 abertas. */
  const [presencaInteira, setPresencaInteira] = useState(false)

  /**
   * Balde sob o cursor no gráfico. Fica aqui, e não num tooltip flutuante preso
   * à barra, por causa da rolagem: o contêiner do gráfico é `overflow-x-auto`, e
   * um filho posicionado fora dele seria cortado — nas barras das pontas, que
   * são justamente as que mais se consulta. Além disso, um valor que aparece no
   * cabeçalho também funciona no celular, onde não existe "passar o mouse": o
   * toque na barra mostra o mesmo número.
   */
  const [baldeEmFoco, setBaldeEmFoco] = useState<string | null>(null)

  /*
    `useMemo` e não um objeto solto: este valor é dependência do `useCallback`
    que carrega a tela. Recriado a cada render, dispararia uma requisição por
    render — um laço de recarga infinito.
  */
  const consulta = useMemo(
    () => ({ ...paramsPeriodo(periodo, de, ate), tipo, vigencia }),
    [periodo, de, ate, tipo, vigencia]
  )

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const { data } = await api.get<Gestao>('/api/pedagogico/gestao', { params: consulta })
      setDados(data)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      setErro(msg ?? 'Não foi possível carregar o painel.')
    } finally {
      setCarregando(false)
    }
  }, [consulta])

  useEffect(() => {
    carregar()
  }, [carregar])

  /*
    Trocar qualquer recorte invalida as duas listas. Sem isto, abrir "Contratos"
    em dezembro, fechar, mudar para novembro e abrir de novo mostraria a lista de
    dezembro ao lado do número de novembro — e a lista existe justamente para
    explicar o número.
  */
  useEffect(() => {
    setFormandos(null)
    setContratosLista(null)
  }, [consulta])

  const abrirDetalhe = useCallback(
    async (qual: 'formandos' | 'contratos') => {
      setDetalhe(qual)
      setErroDetalhe('')
      if (qual === 'formandos' && formandos) return
      if (qual === 'contratos' && contratosLista) return
      setCarregandoDetalhe(true)
      try {
        if (qual === 'formandos') {
          const { data } = await api.get<{ formandos: Formando[] }>(
            '/api/pedagogico/formandos',
            { params: consulta }
          )
          setFormandos(data.formandos)
        } else {
          const { data } = await api.get<{
            iniciados: ContratoDetalhe[]
            jaVigentes: ContratoDetalhe[]
            foraDaConta: ContratoDetalhe[]
          }>('/api/pedagogico/contratos', { params: consulta })
          setContratosLista({
            iniciados: data.iniciados,
            jaVigentes: data.jaVigentes,
            foraDaConta: data.foraDaConta,
          })
        }
      } catch (err: unknown) {
        const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
        setErroDetalhe(msg ?? 'Não foi possível carregar a lista.')
      } finally {
        setCarregandoDetalhe(false)
      }
    },
    [consulta, formandos, contratosLista]
  )

  /* ── Derivados ── */
  const gran = dados?.evolucao.granularidade ?? 'dia'
  const serie = dados?.evolucao.serie ?? []
  const maiorBalde = serie.reduce((m, p) => Math.max(m, p.aulas), 0)
  const pontoEmFoco = serie.find((p) => p.inicio === baldeEmFoco) ?? null

  const presencaTodas = dados?.presenca ?? []
  const presencaTop = presencaInteira ? presencaTodas : presencaTodas.slice(0, 12)
  const maiorUF = presencaTodas[0]?.alunos ?? 0
  const ocultasPresenca = presencaTodas.length - presencaTop.length

  /*
    Só a faixa de datas, sem preposição nem adjetivo. O rótulo é usado em duas
    frases diferentes, e um texto que já traga "todo o histórico" dentro de si
    produzia "O que aconteceu DE TODO O HISTÓRICO (01/03/2025 a ...)" no
    cabeçalho. Quem põe a moldura é cada frase.
  */
  const faixaDatas = dados
    ? `${dataCurta(dados.periodo.de)} a ${dataCurta(dados.periodo.ate)}`
    : ''

  return (
    <div className="space-y-6">
      {/* ── Cabeçalho ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Painel de Gestão</h1>
          <p className="text-sm text-muted-foreground">
            {!dados ? (
              'A Storm inteira, por período.'
            ) : dados.periodo.tudo ? (
              <>Todo o histórico — de {faixaDatas}.</>
            ) : (
              <>O que aconteceu de {faixaDatas}.</>
            )}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={carregar} disabled={carregando}>
          {carregando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span className="ml-2 hidden sm:inline">Atualizar</span>
          <span className="sr-only sm:hidden">Atualizar</span>
        </Button>
      </div>

      {/*
        Os três recortes empilham no celular e vão para a linha a partir de 640px.
        `min-w-0` nos filhos: sem ele o Select não encolhe e estoura a linha.
      */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="min-w-0 flex-1">
            <Select value={periodo} onValueChange={setPeriodo}>
              <SelectTrigger aria-label="Período" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIODOS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 flex-1">
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger aria-label="Tipo de contrato" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIPOS.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 flex-1">
            <Select value={vigencia} onValueChange={setVigencia}>
              <SelectTrigger aria-label="Vigência do contrato" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VIGENCIAS.map((v) => (
                  <SelectItem key={v.value} value={v.value}>
                    {v.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/*
          As duas datas só aparecem quando são úteis. `type="date"` em vez de um
          calendário próprio: o projeto não tem date picker, e o nativo já traz
          teclado de data no celular e o formato local no desktop de graça.
        */}
        {periodo === 'personalizado' && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Label htmlFor="de" className="text-xs text-muted-foreground">
                Data inicial
              </Label>
              <Input
                id="de"
                type="date"
                value={de}
                max={ate}
                onChange={(e) => setDe(e.target.value)}
                className="mt-1 w-full"
              />
            </div>
            <div className="min-w-0 flex-1">
              <Label htmlFor="ate" className="text-xs text-muted-foreground">
                Data final
              </Label>
              <Input
                id="ate"
                type="date"
                value={ate}
                min={de}
                onChange={(e) => setAte(e.target.value)}
                className="mt-1 w-full"
              />
            </div>
          </div>
        )}

        {vigencia === 'ativos' && (
          <p className="text-xs text-muted-foreground">
            &ldquo;Aberto no período&rdquo; é sobreposição: o contrato começou antes do fim do
            período e terminou depois do início dele. Um contrato encerrado em outubro conta
            num recorte de outubro — foi ele que gerou as aulas daquele mês.
          </p>
        )}
      </div>

      {erro && (
        <Card className="border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950">
          <CardContent className="flex items-start gap-2 p-4 text-sm text-red-600 dark:text-red-400">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{erro}</span>
          </CardContent>
        </Card>
      )}

      {carregando && !dados && (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {dados && (
        <>
          {/* ───────── O que aconteceu no período ───────── */}
          <section className="space-y-3">
            <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              O que aconteceu no período
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/*
                Vaga COMPRADA, não vaga ocupada. Num contrato de afinidade a
                empresa paga as 150, manda 109 elegíveis e 23 entram; o card
                conta 150, porque a pergunta é comercial. A distância entre
                vendido e ativado vai no detalhe — é o que impede o número
                grande de virar vaidade.
              */}
              <Indicador
                icone={Ticket}
                titulo="Novas vagas contratadas"
                valor={numero.format(dados.vagas.novas)}
                detalhe={
                  <>
                    Em {numero.format(dados.vagas.contratos)} contrato(s) iniciado(s) no
                    período. É vaga comprada, não vaga ocupada —{' '}
                    {numero.format(dados.vagas.usadas)} já tem pessoa vinculada.
                    {dados.vagas.emAfinidade > 0 && (
                      <span className="mt-1 block">
                        {numero.format(dados.vagas.emAfinidade)} em{' '}
                        {numero.format(dados.vagas.contratosAfinidade)} contrato(s) de
                        afinidade, onde a empresa paga a vaga antes de alguém ativar:{' '}
                        {numero.format(dados.vagas.elegiveisListados)} pessoa(s) foram
                        listadas como elegíveis.
                      </span>
                    )}
                  </>
                }
              />

              {/*
                O card mais largo da tela, e o que faltava: "quanta gente a Storm
                tocou", que não é o mesmo que "quanta gente estudou". No
                histórico inteiro a diferença é de 1.844 pessoas — mostrar só
                quem concluiu aula apagava todas elas do painel.

                É UNIÃO de três sinais, não soma: entrou na base, conversou, ou
                teve atividade. Quem fez as três coisas é uma pessoa, não três.
              */}
              <Indicador
                icone={UsersRound}
                titulo="Pessoas alcançadas no período"
                valor={numero.format(dados.alcance.pessoas)}
                detalhe={
                  <>
                    Toda pessoa que a Storm tocou no período: entrou na base, conversou com
                    o bot ou teve atividade. Contada uma vez só, mesmo que tenha feito as
                    três coisas.
                    {/*
                      "Se sobrepõem" não é ressalva decorativa. Os quatro sinais
                      não são degraus de um funil: num recorte de contratos
                      ativos, por exemplo, deu 103 que conversaram e 105 com
                      atividade — atividade sem mensagem na janela existe. Sem
                      esta frase a linha se lê como funil, e um funil que SOBE
                      no meio parece conta errada.
                    */}
                    <span className="mt-1 block">
                      Dentro desses: {numero.format(dados.alcance.novos)} entraram na base no
                      período, {numero.format(dados.alcance.conversaram)} conversaram,{' '}
                      {numero.format(dados.alcance.comAtividade)} tiveram atividade e{' '}
                      {numero.format(dados.alcance.concluiramAula)} concluíram ao menos uma
                      aula. Os sinais se sobrepõem — a mesma pessoa costuma estar em vários.
                    </span>
                    {dados.alcance.elegiveisAfinidade > 0 && (
                      <span className="mt-1 block">
                        Inclui {numero.format(dados.alcance.elegiveisAfinidade)} elegível(is)
                        de afinidade listado(s) no período que ainda não entraram — gente
                        autorizada, com a vaga já paga, sem cadastro ainda.
                      </span>
                    )}
                    {/*
                      Só quando acrescenta algo. Em "todo o histórico" a base
                      inteira e os "entraram no período" são o mesmo número por
                      definição — todo mundo entrou dentro da janela —, e repetir
                      3.387 duas vezes em frases diferentes faz o leitor procurar
                      a diferença que não existe.
                    */}
                    {dados.alcance.baseTotal !== dados.alcance.novos && (
                      <span className="mt-1 block">
                        A base inteira deste recorte tem{' '}
                        {numero.format(dados.alcance.baseTotal)} aluno(s) cadastrado(s), de
                        qualquer época.
                      </span>
                    )}
                  </>
                }
              />

              {/*
                Os números são um funil encaixado dentro do card anterior: quem
                concluiu uma aula necessariamente teve atividade, e quem teve
                atividade necessariamente foi alcançado.
              */}
              <Indicador
                icone={Users}
                titulo="Usuários que concluíram aula"
                valor={numero.format(dados.usuarios.total)}
                detalhe={
                  <>
                    Pessoas que concluíram ao menos uma aula no período, contadas uma vez
                    só. É o último degrau do card ao lado.
                    <span className="mt-1 block">
                      Dos {numero.format(dados.alcance.pessoas)} alcançados,{' '}
                      {numero.format(dados.usuarios.comAtividade)} tiveram atividade e{' '}
                      {numero.format(dados.usuarios.total)} concluíram uma aula. Os{' '}
                      {numero.format(
                        Math.max(0, dados.usuarios.comAtividade - dados.usuarios.total)
                      )}{' '}
                      do meio começaram algo e não terminaram nenhuma aula.
                    </span>
                  </>
                }
              />

              <Indicador
                icone={BookOpenCheck}
                titulo="Aulas feitas no período"
                valor={numero.format(dados.aulas.total)}
                detalhe={
                  <>
                    {numero.format(dados.aulas.curso)} no curso e{' '}
                    {numero.format(dados.aulas.preview)} no preview, por{' '}
                    {numero.format(dados.aulas.alunos)} aluno(s).
                  </>
                }
              />

              {/*
                PESSOAS, não eventos. A contagem de eventos dava 29 para 28
                pessoas: uma aluna concluiu o curso duas vezes. O card mostrava
                duas formadas onde havia uma, e o número não fechava com a lista
                de nomes que ele mesmo abre.
              */}
              <Indicador
                icone={Award}
                titulo="Formados no período"
                valor={numero.format(dados.formados.alunos)}
                aoAbrir={() => abrirDetalhe('formandos')}
                rotuloAcao={
                  dados.formados.alunos > 0
                    ? 'Ver os formados e os áudios'
                    : 'Ver a lista (vazia neste recorte)'
                }
                detalhe={
                  <>
                    Pessoas distintas que concluíram o curso, contadas uma vez só.
                    {dados.formados.eventos > dados.formados.alunos && (
                      <span className="mt-1 block">
                        Houve {numero.format(dados.formados.eventos)} conclusões para{' '}
                        {numero.format(dados.formados.alunos)} pessoa(s) — alguém concluiu o
                        curso mais de uma vez. O card conta a pessoa.
                      </span>
                    )}
                  </>
                }
              />

              <Indicador
                icone={FileText}
                titulo="Contratos iniciados no período"
                valor={numero.format(dados.contratos.iniciados)}
                aoAbrir={() => abrirDetalhe('contratos')}
                rotuloAcao="Ver os contratantes, o modelo e as vagas"
                detalhe={
                  <>
                    {tipo === 'todos' && dados.contratos.iniciados > 0 && (
                      <>
                        {numero.format(dados.contratos.b2b)} B2B e{' '}
                        {numero.format(dados.contratos.b2c)} B2C.{' '}
                      </>
                    )}
                    {numero.format(dados.contratos.vigentesNoFim)} ainda vigente(s) no fim do
                    período. A carteira que estava rodando era de{' '}
                    {numero.format(dados.contratos.carteiraAtiva)} contrato(s).
                    {/*
                      Dizer a fonte não é preciosismo: a tela de Administração →
                      Contratos mostra 43 linhas e esta conta outras 84, e quem
                      vê as duas conclui que uma está errada. Não está — são
                      tabelas diferentes.
                    */}
                    <span className="mt-1 block">
                      Conta o contrato que opera no StormBot, não o cadastro da tela de
                      Contratos — que tem menos linhas, porque nem todo contrato ativo chegou
                      a ser cadastrado lá.
                      {dados.contratos.foraDaConta > 0 && (
                        <>
                          {' '}
                          {numero.format(dados.contratos.foraDaConta)} linha(s) ficaram de
                          fora por não serem contrato de cliente: baldes internos (Storm
                          Education, Bolsistas, Turmas, Influencers) e testes.
                        </>
                      )}
                    </span>
                  </>
                }
              />
            </div>
          </section>

          {/* ───────── O que ajuda a agir ───────── */}
          <section className="space-y-3">
            <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              O que ajuda a agir
            </h2>

            {/*
              Insights só aparecem quando há sinal. A proposta é explícita nisso,
              e um painel que inventa insight todo dia ensina o gestor a pular a
              seção.
            */}
            {dados.insights.length > 0 && (
              <div className="grid gap-4 lg:grid-cols-2">
                {dados.insights.map((i, idx) => {
                  const eixo = ROTULO_INSIGHT[i.tipo]
                  return (
                    <Card key={idx} className={cn(eixo?.borda)}>
                      <CardHeader className="pb-2">
                        <CardDescription className="flex items-center gap-2">
                          <Lightbulb className={cn('h-4 w-4 shrink-0', eixo?.icone)} />
                          <Badge variant="outline" className={cn(eixo?.selo)}>
                            {eixo?.rotulo ?? i.tipo}
                          </Badge>
                        </CardDescription>
                        <CardTitle className="text-base leading-snug">{i.titulo}</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3 pt-0">
                        <p className="text-sm text-muted-foreground">{i.detalhe}</p>
                        {i.href && (
                          <Button variant="outline" size="sm" onClick={() => router.push(i.href!)}>
                            Ver os dados
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}

            {/* ── Fila de renovações ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarClock className="h-4 w-4" />
                  Fila de renovações
                </CardTitle>
                <CardDescription>
                  Contratos vigentes hoje, ordenados pela próxima data de agir.
                  &ldquo;Avisar&rdquo; marca os 60 dias finais — o contrato não tem campo de
                  prazo de aviso, então essa janela é convenção desta tela, não cláusula.
                  Vagas contratadas não são valor recebido.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {dados.renovacoes.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nenhum contrato vigente neste recorte.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Contratante</TableHead>
                        <TableHead className="whitespace-nowrap">Termina em</TableHead>
                        <TableHead className="whitespace-nowrap">Adesão</TableHead>
                        <TableHead className="whitespace-nowrap">Ativos no período</TableHead>
                        <TableHead className="whitespace-nowrap">Formados</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dados.renovacoes.map((r) => (
                        <TableRow key={r.contractId}>
                          <TableCell>
                            <p className="font-medium">{r.contratante}</p>
                            <p className="text-xs uppercase text-muted-foreground tabular-nums">
                              #{r.contractId} · {r.tipo}
                            </p>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums">
                            {dataCurta(r.terminaEm)}
                            <br />
                            {r.janelaDeAviso ? (
                              <Badge
                                variant="outline"
                                className="mt-1 gap-1 bg-storm-amarelo/20 text-storm-amarelo-texto"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                avisar · {r.diasAteOTermino}d
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                em {numero.format(r.diasAteOTermino)} dias
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums">
                            {r.adesao === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <>
                                {r.adesao}%
                                <br />
                                <span className="text-xs text-muted-foreground">
                                  {r.vagasUsadas}/{r.vagasContratadas} vagas
                                </span>
                              </>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums">
                            {r.alunosAtivosNoPeriodo}
                            <br />
                            <span className="text-xs text-muted-foreground">
                              de {r.alunos} aluno(s)
                            </span>
                          </TableCell>
                          <TableCell className="text-sm tabular-nums">{r.formandos}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* ── Evolução e alcance ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="h-4 w-4" />
                  Evolução e alcance
                </CardTitle>
                <CardDescription>
                  Aulas concluídas por {NOME_GRANULARIDADE[gran]}, de{' '}
                  {dataCurta(dados.periodo.de)} a {dataCurta(dados.periodo.ate)}.
                  {gran !== 'dia' && (
                    <>
                      {' '}
                      O balde cresceu com a janela: {dados.periodo.dias} dias em barras
                      diárias não caberiam na tela.
                    </>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/*
                  `maiorBalde === 0` e não só `serie.length === 0`: num recorte
                  sem aula a série vem cheia e toda zerada, e a tela desenhava um
                  retângulo vazio com a escala marcando "0 / 0 / 0" — um gráfico
                  que parece quebrado quando a resposta é "não houve aula".
                */}
                {serie.length === 0 || maiorBalde === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nenhuma aula concluída no período.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {/*
                      A leitura do balde em foco. Ocupa altura fixa mesmo vazia
                      para o gráfico não pular um degrau toda vez que o cursor
                      entra e sai de uma barra.
                    */}
                    <div className="flex min-h-[1.5rem] flex-wrap items-baseline justify-end gap-x-3 text-xs">
                      {pontoEmFoco ? (
                        <span className="font-medium tabular-nums">
                          {rotuloBalde(pontoEmFoco.inicio, gran)} ·{' '}
                          <span className="text-storm-ciano-texto">
                            {numero.format(pontoEmFoco.aulas)} aula(s)
                          </span>{' '}
                          · {numero.format(pontoEmFoco.alunos)} aluno(s)
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Passe o mouse — ou toque — numa barra para ver o {NOME_GRANULARIDADE[gran]}.
                        </span>
                      )}
                    </div>

                    <div className="flex gap-2" onMouseLeave={() => setBaldeEmFoco(null)}>
                      {/* Rótulo do eixo Y, de pé ao lado da escala. */}
                      <span className="hidden h-40 shrink-0 items-center text-[10px] uppercase tracking-wide text-muted-foreground [writing-mode:vertical-rl] sm:flex sm:rotate-180">
                        Aulas concluídas
                      </span>

                      {/*
                        A escala do Y fica FORA do contêiner que rola. Se ficasse
                        dentro, sumiria para a esquerda assim que alguém rolasse
                        o gráfico no celular — e uma escala que some é pior que
                        nenhuma, porque as barras continuam parecendo medidas.
                      */}
                      <div className="flex h-40 w-8 shrink-0 flex-col justify-between text-right text-[10px] tabular-nums text-muted-foreground">
                        <span>{numero.format(maiorBalde)}</span>
                        <span>{numero.format(Math.round(maiorBalde / 2))}</span>
                        <span>0</span>
                      </div>

                      <div className="min-w-0 flex-1 overflow-x-auto">
                        {/*
                          SEM `items-end` aqui — e isso é a diferença entre o
                          gráfico funcionar e não funcionar.

                          `items-end` (align-items: flex-end) faz cada coluna ter
                          a altura do próprio conteúdo em vez de esticar até os
                          160px do `h-40`. Com o pai de altura automática, o
                          `height: X%` da barra não tem contra o que resolver,
                          vira `auto`, e toda barra cai no `min-h-[2px]` — vários
                          tracinhos idênticos no rodapé de um retângulo vazio.
                          Quem ancora a barra embaixo é o `justify-end` da
                          coluna, não o alinhamento da linha.
                        */}
                        <div
                          role="list"
                          aria-label={`Aulas concluídas por ${NOME_GRANULARIDADE[gran]}, de ${dataCurta(dados.periodo.de)} a ${dataCurta(dados.periodo.ate)}`}
                          className="relative flex h-40 min-w-full gap-[2px] border-b border-border"
                        >
                          {/* Linhas de referência do topo e do meio da escala. */}
                          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border/70" />
                          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border/70" />

                          {serie.map((p) => {
                            const emFoco = p.inicio === baldeEmFoco
                            return (
                              <div
                                key={p.inicio}
                                role="listitem"
                                aria-label={`${rotuloBalde(p.inicio, gran)}: ${p.aulas} aula(s), ${p.alunos} aluno(s)`}
                                className="relative flex min-w-[6px] flex-1 cursor-default flex-col justify-end"
                                onMouseEnter={() => setBaldeEmFoco(p.inicio)}
                                /* Toque: no celular não existe hover, e sem isto
                                   o número simplesmente nunca apareceria lá. */
                                onTouchStart={() => setBaldeEmFoco(p.inicio)}
                              >
                                <div
                                  className={cn(
                                    'min-h-[2px] w-full rounded-t transition-colors',
                                    // `-destaque` e nao `-ciano`: no tema claro
                                    // o ciano vivo sobre o card branco da
                                    // 1,46:1 e a barra some no hover. Veja o
                                    // comentario do token no globals.css.
                                    emFoco ? 'bg-storm-ciano-destaque' : 'bg-storm-ciano-texto'
                                  )}
                                  style={{ height: `${(p.aulas / maiorBalde) * 100}%` }}
                                />
                              </div>
                            )
                          })}
                        </div>

                        {/* Escala do X: só as pontas e o meio. Um rótulo por
                            barra viraria borrão em qualquer janela maior que uma
                            semana. */}
                        <div className="mt-1 flex min-w-full justify-between text-[10px] tabular-nums text-muted-foreground">
                          <span>{rotuloBalde(serie[0].inicio, gran)}</span>
                          {serie.length > 2 && (
                            <span className="hidden sm:inline">
                              {rotuloBalde(serie[Math.floor(serie.length / 2)].inicio, gran)}
                            </span>
                          )}
                          <span>{rotuloBalde(serie[serie.length - 1].inicio, gran)}</span>
                        </div>
                      </div>
                    </div>

                    <p className="text-center text-[10px] uppercase tracking-wide text-muted-foreground">
                      {NOME_GRANULARIDADE[gran]} — {numero.format(serie.length)} no período
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ── Presença no Brasil ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <MapPin className="h-4 w-4" />
                  Presença no Brasil
                </CardTitle>
                <CardDescription>
                  Alunos por estado, somando os DDDs de cada um. Aproximação declarada: o DDD é
                  do chip, não da cidade onde a pessoa mora.
                  {/*
                    Este card é o único que NÃO é de período, e dizer isso é
                    obrigatório numa tela em que todo o resto é. Presença é onde
                    a base está hoje; recortá-la por janela responderia outra
                    pergunta ("quem estudou em dezembro mora onde?"), que não é a
                    que o mapa faz.
                  */}
                  <span className="mt-1 block">
                    Diferente dos cards acima, este mostra a base inteira do recorte de
                    contrato — não só quem estudou no período.
                  </span>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {maiorUF === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nenhum aluno com telefone brasileiro neste recorte.
                  </p>
                ) : (
                  presencaTop.map((p) => (
                    <div key={p.uf} className="flex items-center gap-3">
                      <span className="w-8 shrink-0 text-xs font-medium tabular-nums">
                        {p.uf}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-storm-ciano-texto"
                          style={{ width: `${(p.alunos / maiorUF) * 100}%` }}
                        />
                      </div>
                      {/* Os DDDs que compõem o estado, só onde há espaço. É o
                          que permite conferir a soma sem abrir o banco. */}
                      {p.ddds.length > 0 && (
                        <span className="hidden w-28 shrink-0 truncate text-right text-[10px] tabular-nums text-muted-foreground md:inline">
                          {p.ddds.join(' ')}
                        </span>
                      )}
                      <span
                        className={cn(
                          'w-14 shrink-0 text-right text-xs tabular-nums',
                          p.alunos === 0 && 'text-muted-foreground'
                        )}
                      >
                        {numero.format(p.alunos)}
                      </span>
                    </div>
                  ))
                )}

                {/*
                  A cauda some por padrão porque 27 linhas num celular empurram o
                  resto da página para fora da tela. Mas ela existe e é
                  consultável — e o estado zerado é informação: "nenhum aluno no
                  Acre" é um fato comercial, enquanto a ausência da linha se lê
                  como dado faltando.
                */}
                {maiorUF > 0 && (ocultasPresenca > 0 || presencaInteira) && (
                  <div className="pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPresencaInteira((v) => !v)}
                      aria-expanded={presencaInteira}
                    >
                      {presencaInteira ? (
                        <>
                          <ChevronRight className="h-4 w-4" />
                          Mostrar só os 12 maiores
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-4 w-4" />
                          Ver os {numero.format(presencaTodas.length)} estados
                          {ocultasPresenca > 0 && (
                            <>
                              {' '}
                              (+{numero.format(ocultasPresenca)}, somando{' '}
                              {numero.format(
                                presencaTodas
                                  .slice(12)
                                  .reduce((s, p) => s + p.alunos, 0)
                              )}{' '}
                              aluno(s))
                            </>
                          )}
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          <p className="text-center text-xs text-muted-foreground">
            Atualizado em{' '}
            {new Intl.DateTimeFormat('pt-BR', {
              dateStyle: 'short',
              timeStyle: 'short',
              timeZone: 'America/Sao_Paulo',
            }).format(new Date(dados.geradoEm))}
          </p>

          {/* ═════════ O detalhe por trás dos dois cards ═════════ */}

          {/* ── Formados e seus áudios ── */}
          <Dialog
            open={detalhe === 'formandos'}
            onOpenChange={(aberto) => !aberto && setDetalhe(null)}
          >
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>Formados no período</DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-2 text-left">
                    <p>
                      Quem concluiu o curso de {faixaDatas}, em que contrato, e o último
                      áudio que a pessoa enviou. Uma linha por pessoa.
                    </p>
                    {/*
                      Esta ressalva não é formalidade. Não existe no dado um
                      campo "áudio de depoimento": o que existe é a última
                      mensagem de áudio recebida daquele aluno. Na prática as
                      duas coisas coincidem — todos os formados têm áudio, e ele
                      cai a minutos da conclusão —, mas quem lê a tela precisa
                      saber que o vínculo é temporal, não declarado.
                    */}
                    <p>
                      O áudio é o <strong>último que o aluno mandou</strong>, não um campo
                      marcado como depoimento — esse campo não existe no StormBot. A hora de
                      cada áudio está na linha para você comparar com a da conclusão.
                    </p>
                  </div>
                </DialogDescription>
              </DialogHeader>

              {carregandoDetalhe && !formandos && (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              )}
              {erroDetalhe && (
                <p className="py-4 text-sm text-red-600 dark:text-red-400">{erroDetalhe}</p>
              )}
              {formandos && formandos.length === 0 && (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Ninguém concluiu o curso neste recorte.
                </p>
              )}
              {formandos && formandos.length > 0 && (
                <ul className="divide-y">
                  {formandos.map((f) => (
                    <LinhaFormando key={f.studentId} f={f} />
                  ))}
                </ul>
              )}
            </DialogContent>
          </Dialog>

          {/* ── Contratantes, modelo e vagas ── */}
          <Dialog
            open={detalhe === 'contratos'}
            onOpenChange={(aberto) => !aberto && setDetalhe(null)}
          >
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>Contratantes</DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-2 text-left">
                    <p>
                      Vem de &ldquo;Contracts&rdquo;, a tabela do StormBot — não do cadastro
                      da tela de Contratos.
                    </p>
                    {/*
                      "Afinidade ou licença" também não existe como coluna. O que
                      separa os dois modelos no dado é o caminho de entrada do
                      aluno: na afinidade a empresa manda uma lista de elegíveis,
                      que vira lote preso ao contrato. Dizer isso aqui é a
                      diferença entre um rótulo conferível e um palpite.
                    */}
                    <p>
                      <strong>Afinidade</strong> é o contrato que tem lista de elegíveis (a
                      empresa manda quem pode entrar); <strong>licença</strong> é o resto. Não
                      há coluna que marque o modelo — isto é derivado da existência do lote de
                      afinidade.
                    </p>
                  </div>
                </DialogDescription>
              </DialogHeader>

              {carregandoDetalhe && !contratosLista && (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              )}
              {erroDetalhe && (
                <p className="py-4 text-sm text-red-600 dark:text-red-400">{erroDetalhe}</p>
              )}
              {contratosLista && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-medium">
                      Iniciados no período ({numero.format(contratosLista.iniciados.length)})
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      É exatamente o que o card conta.
                    </p>
                    {contratosLista.iniciados.length === 0 ? (
                      <p className="py-6 text-center text-sm text-muted-foreground">
                        Nenhum contrato de cliente começou neste período.
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y">
                        {contratosLista.iniciados.map((c) => (
                          <LinhaContrato key={c.contractId} c={c} />
                        ))}
                      </ul>
                    )}
                  </div>

                  {/*
                    Sem esta segunda lista, um recorte de 30 dias responderia "a
                    Storm tem 3 contratos". Eles não entram no card porque não
                    são novos, mas são a carteira que estava rodando.
                  */}
                  {contratosLista.jaVigentes.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium">
                        Já rodavam antes do período (
                        {numero.format(contratosLista.jaVigentes.length)})
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Não entram no card — não são novos —, mas são a carteira que gerou as
                        aulas do período.
                      </p>
                      <ul className="mt-2 divide-y opacity-80">
                        {contratosLista.jaVigentes.map((c) => (
                          <LinhaContrato key={c.contractId} c={c} />
                        ))}
                      </ul>
                    </div>
                  )}

                  {/*
                    As linhas excluídas aparecem, separadas. É o que torna a regra
                    auditável: o card diz quantas ficaram de fora e aqui estão
                    elas, com nome. Se um balde novo surgir com outro nome, não
                    vai estar nesta lista — e o número do card vai mudar.
                  */}
                  {contratosLista.foraDaConta.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium">
                        Fora da conta ({numero.format(contratosLista.foraDaConta.length)})
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Baldes internos e testes iniciados no período. Estão em
                        &ldquo;Contracts&rdquo;, mas não são contrato de cliente — por isso
                        não entram no número do card.
                      </p>
                      <ul className="mt-2 divide-y opacity-70">
                        {contratosLista.foraDaConta.map((c) => (
                          <LinhaContrato key={c.contractId} c={c} />
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  )
}
