import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Texto pronto para comparação de busca: sem acento, sem caixa, sem espaço nas pontas.
 *
 * Existe porque os nomes dos contratantes são digitados à mão e vêm com acento
 * ("Araá", "Consulado Britânico"). Sem isso, quem digita "araa" ou "britanico"
 * não acha o contrato e conclui que ele não existe.
 *
 * A faixa \u0300-\u036f é o bloco de diacríticos combinantes que o NFD separa das
 * letras. Usada no lugar de \p{Diacritic} porque o alvo do TS é ES2017, onde o
 * escape de propriedade Unicode ainda não existe.
 */
export function normalizarBusca(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}
