import { StyleSheet } from 'react-native';

export default StyleSheet.create({
  iconBox: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Disquete (Guardar)
  diskOuter: {
    width: 16,
    height: 16,
    borderRadius: 2.5,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  diskShutter: {
    width: 8,
    height: 4.5,
    borderBottomLeftRadius: 1.2,
    borderBottomRightRadius: 1.2,
    borderWidth: 1.4,
    borderTopWidth: 0,
    marginRight: 2,
  },
  diskLabel: {
    width: 10,
    height: 5.5,
    borderTopLeftRadius: 1.2,
    borderTopRightRadius: 1.2,
  },

  // Flecha izquierda perfectamente centrada (Regresar)
  backArrowWrap: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrowShaft: {
    width: 13,
    height: 2.2,
    borderRadius: 1.1,
    marginLeft: 1.5,
  },
  backArrowHead: {
    position: 'absolute',
    left: 2.5,
    width: 8.5,
    height: 8.5,
    borderLeftWidth: 2.2,
    borderBottomWidth: 2.2,
    transform: [{ rotate: '45deg' }],
  },

  // Cruz (Cancelar / Cerrar)
  closeBar: {
    position: 'absolute',
    width: 14,
    height: 2.2,
    borderRadius: 1.1,
  },
  closeBarA: {
    transform: [{ rotate: '45deg' }],
  },
  closeBarB: {
    transform: [{ rotate: '-45deg' }],
  },

  // Signo Más (Agregar nuevo)
  plusBarH: {
    position: 'absolute',
    width: 15,
    height: 2.3,
    borderRadius: 1.2,
  },
  plusBarV: {
    position: 'absolute',
    width: 2.3,
    height: 15,
    borderRadius: 1.2,
  },

  // Bote de basura (Eliminar)
  trashWrap: {
    width: 16,
    height: 18,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  trashHandle: {
    width: 6,
    height: 2.5,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    borderWidth: 1.6,
    borderBottomWidth: 0,
  },
  trashLid: {
    width: 15,
    height: 2,
    borderRadius: 1,
    marginBottom: 1.5,
  },
  trashBody: {
    width: 12,
    height: 12,
    borderWidth: 1.8,
    borderTopWidth: 1.2,
    borderBottomLeftRadius: 2.5,
    borderBottomRightRadius: 2.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingVertical: 1.5,
  },
  trashRib: {
    width: 1.4,
    height: 6.5,
    borderRadius: 1,
  },

  // Lápiz (Editar)
  pencilWrap: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pencilRotated: {
    alignItems: 'center',
    transform: [{ rotate: '42deg' }],
  },
  pencilEraser: {
    width: 5,
    height: 2.5,
    borderTopLeftRadius: 1.5,
    borderTopRightRadius: 1.5,
    marginBottom: 1,
  },
  pencilShaft: {
    width: 5,
    height: 10,
    borderRadius: 0.5,
  },
  pencilTip: {
    width: 0,
    height: 0,
    borderLeftWidth: 2.5,
    borderRightWidth: 2.5,
    borderTopWidth: 4,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: 0.5,
  },

  // Icono de Filtro (3 barras escalonadas tipo embudo)
  filterWrap: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  filterBarTop: {
    width: 16,
    height: 2.1,
    borderRadius: 1.1,
  },
  filterBarMid: {
    width: 10.5,
    height: 2.1,
    borderRadius: 1.1,
  },
  filterBarBot: {
    width: 5.5,
    height: 2.1,
    borderRadius: 1.1,
  },

  // Icono de Restablecer / Limpiar filtros
  resetArc: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderLeftColor: 'transparent',
    transform: [{ rotate: '-25deg' }],
  },
  resetArrowHead: {
    position: 'absolute',
    left: 2.5,
    top: 4,
    width: 5.5,
    height: 5.5,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    transform: [{ rotate: '-15deg' }],
  },

  // Paloma (Aceptar invitación)
  checkMark: {
    width: 12,
    height: 6.5,
    borderLeftWidth: 2.4,
    borderBottomWidth: 2.4,
    transform: [{ rotate: '-45deg' }],
    marginBottom: 2,
  },

  // Usuario individual
  userHead: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    borderWidth: 2,
    marginBottom: 1.5,
  },
  userShoulders: {
    width: 13,
    height: 6.5,
    borderTopLeftRadius: 6.5,
    borderTopRightRadius: 6.5,
    borderWidth: 2,
    borderBottomWidth: 0,
  },

  // Amigos / Lista compartida
  usersBackHead: {
    position: 'absolute',
    right: 2.5,
    top: 2.5,
    width: 5.5,
    height: 5.5,
    borderRadius: 2.75,
    borderWidth: 1.6,
  },
  usersFrontHead: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.25,
    borderWidth: 1.8,
    marginRight: 3,
    marginBottom: 1,
  },
  usersFrontShoulders: {
    width: 12,
    height: 6,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderWidth: 1.8,
    borderBottomWidth: 0,
    marginRight: 3,
  },

  // Cerrar sesión
  logoutDoor: {
    position: 'absolute',
    left: 2.5,
    width: 8,
    height: 14,
    borderWidth: 2,
    borderRightWidth: 0,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  logoutShaft: {
    width: 9,
    height: 2,
    borderRadius: 1,
    marginLeft: 5,
  },
  logoutHead: {
    position: 'absolute',
    right: 2.5,
    width: 6.5,
    height: 6.5,
    borderTopWidth: 2,
    borderRightWidth: 2,
    transform: [{ rotate: '45deg' }],
  },

  // Lupa (Buscar)
  searchLens: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
    marginRight: 3,
    marginBottom: 3,
  },
  searchHandle: {
    position: 'absolute',
    right: 2.5,
    bottom: 2.5,
    width: 6.5,
    height: 2,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
  },

  // Campana (Notificaciones)
  bellBody: {
    width: 11,
    height: 11,
    borderWidth: 1.8,
    borderBottomWidth: 0,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    marginBottom: 1,
  },
  bellBase: {
    width: 15,
    height: 1.8,
    borderRadius: 1,
  },
  bellClapper: {
    width: 4,
    height: 2.5,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    marginTop: 1,
  },
});
