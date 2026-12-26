'use client'
import { atriumStylis } from '@atrium-lab/contract/stylis'
import CssBaseline from '@mui/material/CssBaseline'
import { createTheme, ThemeProvider } from '@mui/material/styles'
import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter'

const cache = { stylisPlugins: [atriumStylis('stock')] }

const theme = createTheme({
  palette: { primary: { main: '#b4440c' }, background: { default: '#fbf7f2' } },
  typography: { fontFamily: 'Georgia, serif', fontSize: 15 },
  shape: { borderRadius: 4 },
  components: { MuiCssBaseline: { styleOverrides: { a: { color: '#b4440c', fontStyle: 'italic' }, button: { letterSpacing: '0.04em' } } } },
})

export default function Theme({ children }) {
  return (
    <AppRouterCacheProvider options={cache}>
      <ThemeProvider theme={theme}><CssBaseline />{children}</ThemeProvider>
    </AppRouterCacheProvider>
  )
}
