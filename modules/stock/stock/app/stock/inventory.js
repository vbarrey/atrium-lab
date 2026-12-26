'use client'
import AddIcon from '@mui/icons-material/Add'
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, LinearProgress, MenuItem, Paper, Select, Snackbar, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material'
import dayjs from 'dayjs'
import 'dayjs/locale/fr'
import { useState } from 'react'

const ROWS = [['Carte RTX A2000', 'Mérignac', 84, 'success'], ['Clé USB 128 Go', 'Lille', 32, 'warning'], ['SSD CS2241 1 To', 'Mérignac', 6, 'error']]

export default function Inventory() {
  const [open, setOpen] = useState(false)
  const [site, setSite] = useState('all')
  const [done, setDone] = useState(false)
  return (
    <Stack spacing={3}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography id="stock-title" variant="h4" component="h1">Stock</Typography>
        <Chip label={`Relevé du ${dayjs('2026-12-01').locale('fr').format('D MMMM')}`} id="stock-date" />
        <Box sx={{ flex: 1 }} />
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel id="site">Site</InputLabel>
          <Select labelId="site" id="site-select" label="Site" value={site} onChange={(e) => setSite(e.target.value)}>
            <MenuItem value="all">Tous</MenuItem><MenuItem value="lille">Lille</MenuItem><MenuItem value="merignac">Mérignac</MenuItem>
          </Select>
        </FormControl>
        <Button id="receive" variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>Réception</Button>
      </Stack>
      <Paper sx={{ overflowX: 'auto' }}>
        <Table>
          <TableHead><TableRow>{['Produit', 'Site', 'Niveau', 'Suivi'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {ROWS.map(([name, where, level, color]) => (
              <TableRow key={name} hover>
                <TableCell><a href="#">{name}</a></TableCell>
                <TableCell>{where}</TableCell>
                <TableCell sx={{ minWidth: 160 }}><LinearProgress variant="determinate" value={level} color={color} aria-label={`Niveau de ${name}`} /></TableCell>
                <TableCell><Switch defaultChecked={level > 10} slotProps={{ input: { 'aria-label': `Suivre ${name}` } }} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
      <Dialog open={open} onClose={() => setOpen(false)}>
        <DialogTitle>Réception de stock</DialogTitle>
        <DialogContent><TextField label="Référence" margin="dense" fullWidth /></DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Annuler</Button>
          <Button variant="contained" onClick={() => { setOpen(false); setDone(true) }}>Valider</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={done} autoHideDuration={3000} onClose={() => setDone(false)}><Alert severity="success">Réception enregistrée</Alert></Snackbar>
    </Stack>
  )
}
