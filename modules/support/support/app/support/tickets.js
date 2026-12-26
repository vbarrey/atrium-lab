'use client'
import dayjs from 'dayjs'
import 'dayjs/locale/en'
import { useEffect, useRef, useState } from 'react'

// Une librairie peut changer un réglage commun sans prévenir.
dayjs.locale('en')

const TICKETS = [['T-310', 'VPN instable', 'Urgent', 'danger'], ['T-309', 'Imprimante du 2e', 'En cours', 'warning'], ['T-308', 'Nouvel arrivant', 'Résolu', 'success']]

export default function Tickets() {
  const dialog = useRef(null)
  const [keys, setKeys] = useState(0)

  useEffect(() => {
    let modal, active = true
    const element = dialog.current
    // Bootstrap pilote la page sans React : fenêtres et menus passent par document.
    import('bootstrap').then(({ Modal }) => { if (active) modal = Modal.getOrCreateInstance(element) })
    const shortcut = (e) => e.key === 'n' && setKeys((n) => n + 1)
    document.addEventListener('keydown', shortcut)
    return () => {
      active = false
      document.removeEventListener('keydown', shortcut)
      modal?.dispose()
      // Bootstrap ne remet pas tout en place, et cette page reste en mémoire après l'avoir quittée.
      element.classList.remove('show')
      element.style.display = 'none'
    }
  }, [])

  return (
    <div className="container-fluid">
      <div className="d-flex flex-wrap align-items-center gap-3 mb-4">
        <h1 id="support-title" className="mb-0" style={{ fontSize: 28 }}>Support</h1>
        <span className="badge text-bg-secondary">raccourci N : <span id="keys">{keys}</span></span>
        <div className="dropdown ms-auto">
          <button id="filter" className="btn btn-outline-secondary dropdown-toggle" data-bs-toggle="dropdown">Filtrer</button>
          <ul className="dropdown-menu"><li><a className="dropdown-item" href="#">Urgents</a></li><li><a className="dropdown-item" href="#">Résolus</a></li></ul>
        </div>
        <button id="new-ticket" className="btn btn-primary" data-bs-toggle="modal" data-bs-target="#ticket-dialog">Nouveau ticket</button>
      </div>
      <div className="card">
        <div className="card-header">Tickets de {dayjs('2026-12-01').format('MMMM')}</div>
        <table className="table table-striped mb-0">
          <thead><tr><th>Numéro</th><th>Sujet</th><th>État</th></tr></thead>
          <tbody>
            {TICKETS.map(([id, subject, state, color]) => (
              <tr key={id}><td><a href="#">{id}</a></td><td>{subject}</td><td><span className={`badge text-bg-${color}`}>{state}</span></td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div ref={dialog} id="ticket-dialog" className="modal fade" tabIndex={-1} aria-label="Nouveau ticket">
        <div className="modal-dialog"><div className="modal-content">
          <div className="modal-header"><h2 className="modal-title h5">Nouveau ticket</h2><button className="btn-close" data-bs-dismiss="modal" aria-label="Fermer" /></div>
          <div className="modal-body"><label className="form-label" htmlFor="subject">Sujet</label><input id="subject" className="form-control" /></div>
          <div className="modal-footer"><button className="btn btn-primary" data-bs-dismiss="modal">Créer</button></div>
        </div></div>
      </div>
    </div>
  )
}
