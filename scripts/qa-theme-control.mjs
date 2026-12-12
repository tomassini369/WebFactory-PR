const themeName=/^(?:Switch to (?:light|dark) mode|Cambiar a modo (?:claro|oscuro))$/

export function themeControl(scope){
 return scope.getByRole('switch',{name:/^(Dark mode|Modo oscuro)$/}).or(scope.getByRole('checkbox',{name:themeName})).or(scope.getByRole('button',{name:themeName}))
}
