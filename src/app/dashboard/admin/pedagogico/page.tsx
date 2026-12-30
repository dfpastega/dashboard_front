'use client'

/**
 * Painel de Gestão — a primeira tela do grupo Pedagógico, e a página inicial do
 * super admin.
 *
 * Implementa a proposta "Nova página inicial do painel de gestão": uma visão da
 * Storm inteira antes de entrar em cada cliente. A ordem da tela é a ordem do
 * documento — primeiro os totais, depois o que ajuda a agir.
 *
 * Duas decisões que valem explicação:
 *
 * 1. Número que não existe aparece como "não medido", nunca como zero. Zero em
 *    "Diplomas" se lê como "ninguém se formou"; o certo, quando o dado falta, é
 *    dizer que ninguém mediu. O backend manda a lista `indisponivel` justamente
 *    para a tela poder ser honesta sobre isso.
 *
 * 2. Sem biblioteca de gráfico. A série de evolução é desenhada com divs e
 *    altura proporcional — o projeto não tem recharts, e trazer uma dependência
 *    de gráfico para uma barra por dia não se paga.
 */

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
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
  GraduationCap,
  Users,
  BookOpenCheck,
  Award,
  FileText,
  MapPin,
  CalendarClock,
  Lightbulb,
  TrendingUp,
  RefreshCw,
  Loader2,
  Info,
  AlertTriangle,
  ChevronRight,
  ChevronDown,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'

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
  alunosAtivos30d: number
  formandos: number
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

interface Gestao {
  geradoEm: string
  periodo: { de: string; ate: string }
  recorte: { tipo: string }
  alunos: { total: number; comAtividade: number; elegiveisAfinidade: number; semContrato: number }
  usuarios: { total: number }
  aulas: { total: number; curso: number; preview: number }
  diplomas: { total: number; alunos: number }
  contratos: {
    total: number
    vigentes: number
    b2b: number
    b2bVigentes: number
    b2c: number
    b2cVigentes: number
    foraDaConta: number
  }
  presenca: Array<{ ddd: string; uf: string | null; alunos: number }>
  evolucao: {
    alunosNoPeriodo: number
    aulasNoPeriodo: number
    aulasPreviewNoPeriodo: number
    serie: Array<{ dia: string; aulas: number; alunos: number }>
  }
  renovacoes: Renovacao[]
  insights: Array<{ tipo: string; titulo: string; detalhe: string; href?: string }>
  indisponivel: Array<{ item: string; motivo: string }>
}

const PERIODOS = [
  { value: '7', label: 'Últimos 7 dias' },
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '365', label: 'Últimos 12 meses' },
]

const TIPOS = [
  { value: 'todos', label: 'Todos os contratos' },
  { value: 'b2b', label: 'Só B2B' },
  { value: 'b2c', label: 'Só B2C' },
]

const numero = new Intl.NumberFormat('pt-BR')

/**
 * Rótulo do selo de insight.
 *
 * O backend manda o valor de máquina (`comercial` / `pedagogico`, sem acento,
 * porque é chave e não texto). Renderizar o valor cru com `capitalize` punha
 * "Pedagogico" na tela — e o grupo do menu se chama "Pedagógico".
 */
const ROTULO_INSIGHT: Record<string, { rotulo: string; selo: string; icone: string; borda: string }> = {
  /*
    Cada eixo tem a sua cor da Storm, e a razão é de leitura, não de enfeite:
    os dois tipos de insight aparecem na mesma grade, lado a lado, e a cor
    deixa separar "isto é de vendas" de "isto é de aprendizagem" antes de ler.
  */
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

/**
 * Um indicador do bloco "O que aparece primeiro".
 *
 * Com `aoAbrir`, o card inteiro vira alvo de clique — é o que o gestor tenta
 * fazer antes de procurar um botão. O clique mora num `<button>` esticado por
 * cima do card, e não num `onClick` na `<Card>`, por um motivo concreto: um
 * `div` clicável não recebe foco pelo teclado, não dispara com Enter nem com
 * espaço, e não é anunciado como botão. O `<button>` resolve os três de graça.
 *
 * O texto dele é `sr-only` porque o card já diz tudo visualmente; sem esse
 * texto, quem usa leitor de tela ouviria só "botão".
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
            <span className="mt-2 block font-medium text-storm-ciano-texto">
              {rotuloAcao}
            </span>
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
          <span className="tabular-nums">· formou em {dataHora(f.formouEm)}</span>
          {f.diplomas > 1 && <span>· {f.diplomas} conclusões</span>}
        </p>
      </div>

      <div className="shrink-0 sm:w-[260px]">
        {f.audio ? (
          <>
            {/*
              `preload="none"`: com 28 formandos abertos de uma vez, qualquer
              outro valor começaria 28 downloads de áudio ao abrir o modal.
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
          {c.fim && <span className="tabular-nums">· até {dataCurta(c.fim)}</span>}
        </p>
      </div>

      <div className="shrink-0 text-xs tabular-nums sm:w-[190px] sm:text-right">
        <p className="text-sm font-medium">
          {numero.format(c.vagasContratadas)} vaga(s)
          {c.adesao !== null && (
            <span className="ml-1 font-normal text-muted-foreground">
              · {c.adesao}% usadas
            </span>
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

export default function PainelGestaoPage() {
  const router = useRouter()
  const [dados, setDados] = useState<Gestao | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [dias, setDias] = useState('30')
  /*
    B2C é o recorte de abertura por decisão de produto, não por ser o padrão do
    backend (lá continua 'todos'). Vale lembrar o efeito ao ler a tela: em B2C o
    "Total de alunos" é pequeno porque cada matrícula individual é um contrato
    seu — e a mesma pessoa pode ter mais de um.
  */
  const [tipo, setTipo] = useState('b2c')

  /* ── O detalhe que abre a partir dos cards ──
     Carregado só quando o modal abre: são duas consultas a mais, e a maioria
     das visitas ao painel nunca abre nenhuma das duas. */
  const [detalhe, setDetalhe] = useState<'formandos' | 'contratos' | null>(null)
  const [formandos, setFormandos] = useState<Formando[] | null>(null)
  const [contratosLista, setContratosLista] = useState<{
    contratos: ContratoDetalhe[]
    foraDaConta: ContratoDetalhe[]
  } | null>(null)
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false)
  const [erroDetalhe, setErroDetalhe] = useState('')

  /** Presença no Brasil: 12 DDDs fechada, a lista inteira aberta. */
  const [presencaInteira, setPresencaInteira] = useState(false)

  /**
   * Dia sob o cursor no gráfico. Fica aqui, e não num tooltip flutuante preso à
   * barra, por causa da rolagem: o contêiner do gráfico é `overflow-x-auto`, e
   * um filho posicionado fora dele seria cortado — nas barras das pontas, que
   * são justamente as que mais se consulta. Além disso, um valor que aparece no
   * cabeçalho também funciona no celular, onde não existe "passar o mouse": o
   * toque na barra mostra o mesmo número.
   */
  const [diaEmFoco, setDiaEmFoco] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const { data } = await api.get<Gestao>('/api/pedagogico/gestao', {
        /*
          `dias - 1` e não `dias`: o backend trata `ate` como inclusivo, então
          "últimos 30 dias" com `de = hoje - 30` devolveria 31 dias contando as
          duas pontas. Hoje conta como um dos 30.
        */
        params: { de: diaISO(parseInt(dias, 10) - 1), ate: diaISO(0), tipo },
      })
      setDados(data)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      setErro(msg ?? 'Não foi possível carregar o painel.')
    } finally {
      setCarregando(false)
    }
  }, [dias, tipo])

  useEffect(() => {
    carregar()
  }, [carregar])

  /*
    Trocar o recorte invalida as duas listas. Sem isto, abrir "Contratos" em
    B2C, fechar, mudar para B2B e abrir de novo mostraria a lista de B2C ao lado
    do número de B2B — e a lista existe justamente para explicar o número.
  */
  useEffect(() => {
    setFormandos(null)
    setContratosLista(null)
  }, [tipo])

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
            { params: { tipo } }
          )
          setFormandos(data.formandos)
        } else {
          const { data } = await api.get<{
            contratos: ContratoDetalhe[]
            foraDaConta: ContratoDetalhe[]
          }>('/api/pedagogico/contratos', { params: { tipo } })
          setContratosLista({ contratos: data.contratos, foraDaConta: data.foraDaConta })
        }
      } catch (err: unknown) {
        const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
        setErroDetalhe(msg ?? 'Não foi possível carregar a lista.')
      } finally {
        setCarregandoDetalhe(false)
      }
    },
    [tipo, formandos, contratosLista]
  )

  const maiorDia = dados?.evolucao.serie.reduce((m, p) => Math.max(m, p.aulas), 0) ?? 0
  const serie = dados?.evolucao.serie ?? []
  const pontoEmFoco = serie.find((p) => p.dia === diaEmFoco) ?? null
  // 12 UFs cobrem a cauda longa sem virar uma lista de 40 linhas no celular.
  const presencaTop = presencaInteira ? (dados?.presenca ?? []) : (dados?.presenca ?? []).slice(0, 12)
  const totalPresenca = (dados?.presenca ?? []).reduce((s, p) => s + p.alunos, 0)
  const ocultosPresenca = (dados?.presenca.length ?? 0) - presencaTop.length

  return (
    <div className="space-y-6">
      {/* ── Cabeçalho e recortes ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Painel de Gestão</h1>
          <p className="text-sm text-muted-foreground">
            A Storm inteira antes de entrar em cada cliente.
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
        Os dois recortes empilham no celular e ficam lado a lado a partir de 640px.
        `min-w-0` nos filhos: sem ele o Select não encolhe e estoura a linha.
      */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <Select value={dias} onValueChange={setDias}>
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
          {/* ───────── O que aparece primeiro ───────── */}
          <section className="space-y-3">
            <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              O que aparece primeiro
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Indicador
                icone={GraduationCap}
                titulo="Total de alunos"
                valor={numero.format(dados.alunos.total + dados.alunos.elegiveisAfinidade)}
                detalhe={
                  <>
                    {numero.format(dados.alunos.total)} com cadastro
                    {dados.alunos.elegiveisAfinidade > 0 && (
                      <> + {numero.format(dados.alunos.elegiveisAfinidade)} elegíveis de afinidade que ainda não entraram</>
                    )}
                    . Vaga contratada sem pessoa vinculada não entra na conta.
                    {/*
                      A composição é o ponto: a maior parte da base não está em
                      contrato de cliente nenhum. Sem isto à vista, o número
                      grande sugere carteira — e não é isso que ele mede.
                    */}
                    {dados.alunos.semContrato > 0 && (
                      <span className="mt-1 block">
                        Desses, {numero.format(dados.alunos.semContrato)} (
                        {Math.round((dados.alunos.semContrato / dados.alunos.total) * 100)}%) estão
                        fora de contrato de cliente: o contrato deles é um balde interno
                        (Storm Education, Bolsistas, Turmas, Influencers) ou um teste.
                        {/*
                          A pergunta que esta frase existe para responder é
                          "isso é preview?". Não é: preview é o CURSO que a
                          pessoa fez (`courseId` 2) e aparece no card de aulas.
                          Aqui o recorte é o CONTRATO em que ela está pendurada.
                          Os dois eixos são independentes -- dá para estar num
                          contrato de cliente e só ter feito preview, e dá para
                          estar no balde e ter feito o curso inteiro.
                        */}
                        <span className="mt-1 block">
                          Não é o mesmo que preview: preview é o curso que a pessoa fez,
                          isto é o contrato em que ela está. São eixos independentes.
                        </span>
                      </span>
                    )}
                  </>
                }
              />

              {/*
                Os três números deste card são um funil, e antes eles apareciam
                soltos: "1.546 usuários" ao lado de "2.543 interagiram com o
                bot" se lê como contradição -- parece que faltam mil pessoas.
                Não falta nenhuma: cada degrau está contido no anterior.
                Cadastrados ⊇ mexeram no bot ⊇ concluíram ao menos uma aula.
                Escrito como funil, a diferença entre os degraus vira a
                informação (quem entrou e não terminou nem a primeira aula) em
                vez de virar dúvida sobre a conta.
              */}
              <Indicador
                icone={Users}
                titulo="Usuários que concluíram uma aula"
                valor={numero.format(dados.usuarios.total)}
                detalhe={
                  <>
                    Pessoas com ao menos uma aula CONCLUÍDA em toda a história, preview
                    incluído — contadas uma vez só.
                    <span className="mt-1 block">
                      O caminho até aqui: {numero.format(dados.alunos.total)} cadastrados →{' '}
                      {numero.format(dados.alunos.comAtividade)} chegaram a mexer no bot →{' '}
                      {numero.format(dados.usuarios.total)} concluíram uma aula. Os{' '}
                      {numero.format(
                        Math.max(0, dados.alunos.comAtividade - dados.usuarios.total)
                      )}{' '}
                      do meio abriram a conversa e não terminaram nem a primeira aula.
                    </span>
                  </>
                }
              />

              <Indicador
                icone={BookOpenCheck}
                titulo="Total de aulas feitas"
                valor={numero.format(dados.aulas.total)}
                detalhe={
                  <>
                    {numero.format(dados.aulas.curso)} no curso e{' '}
                    {numero.format(dados.aulas.preview)} no preview.
                  </>
                }
              />

              <Indicador
                icone={Award}
                titulo="Diplomas entregues"
                valor={numero.format(dados.diplomas.total)}
                aoAbrir={() => abrirDetalhe('formandos')}
                rotuloAcao={`Ver os ${numero.format(dados.diplomas.alunos)} formandos e os áudios`}
                detalhe={
                  <>
                    {numero.format(dados.diplomas.alunos)} formando(s). Mais diplomas que
                    formandos significa que alguém concluiu o curso mais de uma vez.
                  </>
                }
              />

              <Indicador
                icone={FileText}
                titulo={
                  tipo === 'b2b' ? 'Contratos B2B'
                  : tipo === 'b2c' ? 'Contratos B2C'
                  : 'Contratos'
                }
                valor={`${numero.format(dados.contratos.vigentes)} / ${numero.format(dados.contratos.total)}`}
                aoAbrir={() => abrirDetalhe('contratos')}
                rotuloAcao="Ver os contratantes, o modelo e as vagas"
                detalhe={
                  <>
                    Vigentes sobre o total
                    {tipo === 'todos' ? (
                      <>
                        . B2B: {numero.format(dados.contratos.b2bVigentes)} de{' '}
                        {numero.format(dados.contratos.b2b)}. B2C:{' '}
                        {numero.format(dados.contratos.b2cVigentes)} de{' '}
                        {numero.format(dados.contratos.b2c)}.
                      </>
                    ) : (
                      <>
                        {' '}no recorte. A base inteira tem{' '}
                        {numero.format(dados.contratos.b2bVigentes + dados.contratos.b2cVigentes)} de{' '}
                        {numero.format(dados.contratos.b2b + dados.contratos.b2c)}.
                      </>
                    )}
                    {/*
                      Dizer a fonte não é preciosismo: a tela de Administração →
                      Contratos mostra 43 e esta mostra 84, e quem vê as duas
                      conclui que uma está errada. Não está — são tabelas
                      diferentes. Aqui é o contrato que opera; lá é o que foi
                      cadastrado no dashboard.
                    */}
                    <span className="mt-1 block">
                      Conta o contrato que opera no StormBot, não o cadastro da tela de
                      Contratos — que tem menos linhas, porque nem todo contrato ativo chegou
                      a ser cadastrado lá.
                      {dados.contratos.foraDaConta > 0 && (
                        <>
                          {' '}
                          {numero.format(dados.contratos.foraDaConta)} linhas ficaram de fora
                          por não serem contrato de cliente: baldes internos (Storm Education,
                          Bolsistas, Turmas, Influencers) e testes.
                        </>
                      )}
                    </span>
                  </>
                }
              />

              <Indicador
                icone={TrendingUp}
                titulo={`Aulas de ${dataCurta(dados.periodo.de)} a ${dataCurta(dados.periodo.ate)}`}
                valor={numero.format(dados.evolucao.aulasNoPeriodo)}
                detalhe={
                  <>
                    {numero.format(dados.evolucao.alunosNoPeriodo)} aluno(s) estudaram no
                    período, {numero.format(dados.evolucao.aulasPreviewNoPeriodo)} das aulas
                    no preview.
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
              Insights só aparecem quando há sinal. A proposta é explícita nisso, e
              um painel que inventa insight todo dia ensina o gestor a pular a seção.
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
                  Ordenada pela próxima data de agir. &ldquo;Avisar&rdquo; marca os 60 dias
                  finais — o contrato não tem campo de prazo de aviso, então essa janela é
                  convenção desta tela, não cláusula. Vagas contratadas não são valor
                  recebido.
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
                        <TableHead className="whitespace-nowrap">Uso recente</TableHead>
                        <TableHead className="whitespace-nowrap">Formandos</TableHead>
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
                            {r.alunosAtivos30d}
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
                  Aulas concluídas por dia, de {dataCurta(dados.periodo.de)} a{' '}
                  {dataCurta(dados.periodo.ate)}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/*
                  `maiorDia === 0` e não só `serie.length === 0`: com o recorte
                  B2C de abertura a série vem cheia (30 dias) e toda zerada. Sem
                  este teste a tela desenhava um retângulo vazio com a escala
                  marcando "0 / 0 / 0" nos três degraus — um gráfico que parece
                  quebrado quando na verdade a resposta é "não houve aula".
                */}
                {serie.length === 0 || maiorDia === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nenhuma aula concluída no período.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {/*
                      A leitura do dia em foco. Ocupa altura fixa mesmo vazia
                      (`min-h`) para o gráfico não pular um degrau toda vez que o
                      cursor entra e sai de uma barra.
                    */}
                    <div className="flex min-h-[1.5rem] flex-wrap items-baseline justify-end gap-x-3 text-xs">
                      {pontoEmFoco ? (
                        <span className="font-medium tabular-nums">
                          {dataCurta(pontoEmFoco.dia)} ·{' '}
                          <span className="text-storm-ciano-texto">
                            {numero.format(pontoEmFoco.aulas)} aula(s)
                          </span>{' '}
                          · {numero.format(pontoEmFoco.alunos)} aluno(s)
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Passe o mouse — ou toque — numa barra para ver o dia.
                        </span>
                      )}
                    </div>

                    <div
                      className="flex gap-2"
                      onMouseLeave={() => setDiaEmFoco(null)}
                    >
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
                        <span>{numero.format(maiorDia)}</span>
                        <span>{numero.format(Math.round(maiorDia / 2))}</span>
                        <span>0</span>
                      </div>

                      {/*
                        Rola na horizontal no celular em vez de espremer 90 barras
                        em 360px — barra de 2px não comunica nada. `min-w-[6px]`
                        garante que um dia com 1 aula ainda seja visível.
                      */}
                      <div className="min-w-0 flex-1 overflow-x-auto">
                        {/*
                          SEM `items-end` aqui — e isso é a diferença entre o
                          gráfico funcionar e não funcionar.

                          `items-end` (align-items: flex-end) faz cada coluna ter
                          a altura do próprio conteúdo em vez de esticar até os
                          160px do `h-40`. Com o pai de altura automática, o
                          `height: X%` da barra não tem contra o que resolver,
                          vira `auto`, e toda barra cai no `min-h-[2px]` — 28
                          tracinhos idênticos no rodapé de um retângulo vazio.
                          Quem ancora a barra embaixo é o `justify-end` da
                          coluna, não o alinhamento da linha.
                        */}
                        <div
                          role="list"
                          aria-label={`Aulas concluídas por dia, de ${dataCurta(dados.periodo.de)} a ${dataCurta(dados.periodo.ate)}`}
                          className="relative flex h-40 min-w-full gap-[2px] border-b border-border"
                        >
                          {/* Linhas de referência do topo e do meio da escala. */}
                          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border/70" />
                          <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border/70" />

                          {serie.map((p) => {
                            const emFoco = p.dia === diaEmFoco
                            return (
                              <div
                                key={p.dia}
                                role="listitem"
                                aria-label={`${dataCurta(p.dia)}: ${p.aulas} aula(s), ${p.alunos} aluno(s)`}
                                className="relative flex min-w-[6px] flex-1 cursor-default flex-col justify-end"
                                onMouseEnter={() => setDiaEmFoco(p.dia)}
                                /* Toque: no celular não existe hover, e sem isto
                                   o número simplesmente nunca apareceria lá. */
                                onTouchStart={() => setDiaEmFoco(p.dia)}
                              >
                                <div
                                  className={cn(
                                    'min-h-[2px] w-full rounded-t transition-colors',
                                    emFoco ? 'bg-storm-ciano' : 'bg-storm-ciano-texto'
                                  )}
                                  style={{
                                    height: `${maiorDia > 0 ? (p.aulas / maiorDia) * 100 : 0}%`,
                                  }}
                                />
                              </div>
                            )
                          })}
                        </div>

                        {/* Escala do X: só as pontas e o meio. Uma data por barra
                            viraria borrão em qualquer período maior que uma semana. */}
                        <div className="mt-1 flex min-w-full justify-between text-[10px] tabular-nums text-muted-foreground">
                          <span>{dataCurta(serie[0].dia)}</span>
                          {serie.length > 2 && (
                            <span className="hidden sm:inline">
                              {dataCurta(serie[Math.floor(serie.length / 2)].dia)}
                            </span>
                          )}
                          <span>{dataCurta(serie[serie.length - 1].dia)}</span>
                        </div>
                      </div>
                    </div>

                    <p className="text-center text-[10px] uppercase tracking-wide text-muted-foreground">
                      Dia — uma barra por dia, {numero.format(serie.length)} no período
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
                  Concentração por DDD — aproximação declarada: o DDD é do chip, não da
                  cidade onde a pessoa mora.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {presencaTop.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Sem telefone no formato brasileiro neste recorte.
                  </p>
                ) : (
                  presencaTop.map((p) => (
                    <div key={p.ddd} className="flex items-center gap-3">
                      <span className="w-16 shrink-0 text-xs tabular-nums text-muted-foreground">
                        {p.ddd}
                        {p.uf ? ` ${p.uf}` : ''}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-storm-ciano-texto"
                          style={{
                            width: `${presencaTop[0].alunos > 0 ? (p.alunos / presencaTop[0].alunos) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="w-14 shrink-0 text-right text-xs tabular-nums">
                        {numero.format(p.alunos)}
                      </span>
                    </div>
                  ))
                )}
                {/*
                  A cauda longa some por padrão porque 40 linhas de DDD num
                  celular empurram o resto da página para fora da tela. Mas ela
                  existe e é consultável: o botão diz quanta gente está escondida
                  antes de a pessoa decidir abrir.
                */}
                {(ocultosPresenca > 0 || presencaInteira) && (
                  <div className="pt-1">
                    {ocultosPresenca > 0 && (
                      <p className="pb-2 text-xs text-muted-foreground">
                        + {numero.format(ocultosPresenca)} outros DDDs, somando{' '}
                        {numero.format(
                          totalPresenca - presencaTop.reduce((s, p) => s + p.alunos, 0)
                        )}{' '}
                        aluno(s).
                      </p>
                    )}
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
                          Ver todos os {numero.format(dados.presenca.length)} DDDs
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* ───────── O que ainda não medimos ───────── */}
          <Card className="bg-muted/40">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Info className="h-4 w-4" />
                O que esta tela ainda não mede
              </CardTitle>
              <CardDescription>
                Itens da proposta que o dado replicado não responde. Estão aqui em vez de
                aparecerem como zero.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3 text-sm">
                {dados.indisponivel.map((x) => (
                  <div key={x.item}>
                    <dt className="font-medium">{x.item}</dt>
                    <dd className="text-muted-foreground">{x.motivo}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <p className="text-center text-xs text-muted-foreground">
            Atualizado em{' '}
            {new Intl.DateTimeFormat('pt-BR', {
              dateStyle: 'short',
              timeStyle: 'short',
              timeZone: 'America/Sao_Paulo',
            }).format(new Date(dados.geradoEm))}
          </p>

          {/* ═════════ O detalhe por trás dos dois cards ═════════ */}

          {/* ── Formandos e seus áudios ── */}
          <Dialog
            open={detalhe === 'formandos'}
            onOpenChange={(aberto) => !aberto && setDetalhe(null)}
          >
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>Formandos</DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-2 text-left">
                    <p>
                      Quem concluiu o curso neste recorte ({TIPOS.find((t) => t.value === tipo)?.label}
                      ), em que contrato, e o último áudio que a pessoa enviou.
                    </p>
                    {/*
                      Esta ressalva não é formalidade. Não existe no dado um
                      campo "áudio de depoimento": o que existe é a última
                      mensagem de áudio recebida daquele aluno. Na prática as
                      duas coisas coincidem — hoje todos os formandos têm áudio,
                      e ele cai a minutos da conclusão —, mas quem lê a tela
                      precisa saber que o vínculo é temporal, não declarado.
                      Por isso a hora do áudio aparece em cada linha: dá para
                      medir a distância e julgar sozinho.
                    */}
                    <p>
                      O áudio é o <strong>último que o aluno mandou</strong>, não um campo
                      marcado como depoimento — esse campo não existe no StormBot. A hora
                      de cada áudio está na linha para você comparar com a da formatura.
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
                      Os contratos que o card conta, no recorte{' '}
                      {TIPOS.find((t) => t.value === tipo)?.label?.toLowerCase()}. Vem de
                      &ldquo;Contracts&rdquo;, a tabela do StormBot — não do cadastro da tela
                      de Contratos.
                    </p>
                    {/*
                      "Afinidade ou licença" também não existe como coluna. O que
                      separa os dois modelos no dado é o caminho de entrada do
                      aluno: na afinidade a empresa manda uma lista de elegíveis,
                      que vira lote preso ao contrato. Dizer isso aqui é a
                      diferença entre um rótulo conferível e um palpite.
                    */}
                    <p>
                      <strong>Afinidade</strong> é o contrato que tem lista de elegíveis
                      (a empresa manda quem pode entrar); <strong>licença</strong> é o resto.
                      Não há coluna que marque o modelo — isto é derivado da existência do
                      lote de afinidade.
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
                  {contratosLista.contratos.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      Nenhum contrato de cliente neste recorte.
                    </p>
                  ) : (
                    <ul className="divide-y">
                      {contratosLista.contratos.map((c) => (
                        <LinhaContrato key={c.contractId} c={c} />
                      ))}
                    </ul>
                  )}

                  {/*
                    As linhas excluídas aparecem, separadas. É o que torna a regra
                    auditável: o card diz "9 linhas ficaram de fora" e aqui estão
                    elas, com nome. Se um balde novo surgir com outro nome, ele
                    não vai estar nesta lista — e o número do card vai mudar.
                  */}
                  {contratosLista.foraDaConta.length > 0 && (
                    <div>
                      <h3 className="text-sm font-medium">
                        Fora da conta ({numero.format(contratosLista.foraDaConta.length)})
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Baldes internos e testes. Estão em &ldquo;Contracts&rdquo;, mas não
                        são contrato de cliente — por isso não entram no número do card.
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
