'use client'
import dayjs from 'dayjs'
import 'dayjs/locale/fr'
import { ArrowUpRight, Check, ChevronDown, Plus, X } from 'lucide-react'
import { Dialog, Select, Tabs } from 'radix-ui'
import { useState } from 'react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

dayjs.locale('fr')

const KPIS = [['Chiffre du mois', '482 300 €', '+8,2 %'], ['Commandes', '1 204', '+3,1 %'], ['Panier moyen', '400,60 €', '+4,9 %']]
const DATA = [312, 340, 298, 401, 446, 482].map((total, i) => ({ mois: dayjs('2026-07-01').add(i, 'month').format('MMM'), total }))
const ORDERS = [['C-4821', 'Orion Distribution', 'Expédiée', '12 480 €'], ['C-4820', 'Atelier Brun', 'À préparer', '3 150 €'], ['C-4819', 'Nova Santé', 'Facturée', '27 900 €']]
const REGIONS = ['Toutes les régions', 'France', 'Allemagne', 'Espagne']

export default function Dashboard() {
  const [region, setRegion] = useState(REGIONS[0])
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 id="ventes-title">Ventes</h1>
        <div className="ml-auto flex flex-wrap gap-3">
          <Select.Root value={region} onValueChange={setRegion}>
            <Select.Trigger id="region" className="flex h-11 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm">
              <Select.Value /><ChevronDown className="size-4 text-muted" />
            </Select.Trigger>
            <Select.Portal>
              <Select.Content position="popper" sideOffset={6} className="z-50 rounded-md border border-border bg-card p-1 shadow-lg">
                <Select.Viewport>
                  {REGIONS.map((r) => (
                    <Select.Item key={r} value={r} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm outline-none data-highlighted:bg-accent">
                      <Select.ItemText>{r}</Select.ItemText><Select.ItemIndicator><Check className="size-4 text-primary" /></Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.Viewport>
              </Select.Content>
            </Select.Portal>
          </Select.Root>
          <NewOrder />
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        {KPIS.map(([name, value, trend]) => (
          <section key={name} className="rounded-md border border-border bg-card p-5">
            <p className="text-sm text-muted">{name}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
            <p className="mt-2 flex items-center gap-1 text-sm text-primary"><ArrowUpRight className="size-4" />{trend}</p>
          </section>
        ))}
      </div>

      <Tabs.Root defaultValue="chart" className="rounded-md border border-border bg-card p-5">
        <Tabs.List className="mb-4 flex gap-1">
          {[['chart', 'Évolution'], ['orders', 'Commandes']].map(([value, label]) => (
            <Tabs.Trigger key={value} value={value} className="rounded-md px-4 py-2 text-sm text-muted data-[state=active]:bg-accent data-[state=active]:text-primary">{label}</Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="chart" className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={DATA}>
              <XAxis dataKey="mois" tickLine={false} axisLine={false} fontSize={13} />
              <YAxis width={40} tickLine={false} axisLine={false} fontSize={13} />
              <Tooltip cursor={{ fill: 'var(--accent)' }} formatter={(v) => [`${v} k€`, 'Total']} />
              <Bar dataKey="total" fill="var(--primary)" radius={6} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Tabs.Content>
        <Tabs.Content value="orders" className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted"><tr>{['Numéro', 'Client', 'État', 'Montant'].map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {ORDERS.map((row) => (
                <tr key={row[0]} className="border-t border-border">{row.map((cell, i) => <td key={cell} className="py-3 pr-4">{i ? cell : <a href="#">{cell}</a>}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  )
}

function NewOrder() {
  return (
    <Dialog.Root>
      <Dialog.Trigger id="new-order" className="flex h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
        <Plus className="size-4" />Nouvelle commande
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content id="order-dialog" aria-describedby={undefined} className="fixed top-1/2 left-1/2 z-50 flex w-96 -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-md bg-card p-6 shadow-lg">
          <Dialog.Title className="text-lg font-semibold">Nouvelle commande</Dialog.Title>
          <label className="flex flex-col gap-1 text-sm">Client<input className="h-11 rounded-md border border-border px-3" /></label>
          <Dialog.Close className="h-11 rounded-md bg-primary text-sm font-medium text-primary-foreground">Créer</Dialog.Close>
          <Dialog.Close aria-label="Fermer" className="absolute top-4 right-4"><X className="size-5" /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
