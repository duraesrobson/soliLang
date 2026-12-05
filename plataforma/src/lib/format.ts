const duasCasas = (n: number) => String(n).padStart(2, "0");

export function formatarDataHora(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function formatarData(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(
    new Date(iso)
  );
}

export function formatarNumero(valor: number) {
  return new Intl.NumberFormat("pt-BR").format(valor);
}

export function isoLocal(data: Date) {
  return `${data.getFullYear()}-${duasCasas(data.getMonth() + 1)}-${duasCasas(
    data.getDate()
  )}`;
}

export function hojeIso() {
  return isoLocal(new Date());
}

export function inicioDoMesIso() {
  const agora = new Date();
  return `${agora.getFullYear()}-${duasCasas(agora.getMonth() + 1)}-01`;
}

export function inicioDoDiaIso() {
  const agora = new Date();
  agora.setHours(0, 0, 0, 0);
  return agora.toISOString();
}

export function inicioDoDia(dataIso: string) {
  return new Date(`${dataIso}T00:00:00`).toISOString();
}

export function fimDoDia(dataIso: string) {
  return new Date(`${dataIso}T23:59:59.999`).toISOString();
}

export function tempoRelativo(iso: string) {
  const diferenca = Date.now() - new Date(iso).getTime();
  const minutos = Math.round(diferenca / 60000);

  if (minutos < 1) return "agora";
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.round(horas / 24);
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}


export function formatarMoeda(valor: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(valor) || 0);
}


export function plural(
  quantidade: number,
  singular: string,
  plural: string
) {
  return `${formatarNumero(quantidade)} ${quantidade === 1 ? singular : plural}`;
}
