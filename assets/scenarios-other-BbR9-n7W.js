import{n as e}from"./rolldown-runtime-COiEfhsA.js";var t=e({default:()=>n}),n={name:`Fundamentos: Escenario de precio máximo`,call:`Ninguna`,circumscription:`Ninguna`,date:`None`,real:!1,seats:20,threshold_percent:0,census:3e6,participation:2e6,abstention:1e6,nullvotes:0,blankvotes:0,candidatures:[{id:`A`,votes:7e5,seats:7,name:`Candidatura A`},{id:`B`,votes:6e5,seats:6,name:`Candidatura B`},{id:`C`,votes:4e5,seats:4,name:`Candidatura C`},{id:`D`,votes:2e5,seats:2,name:`Candidatura D`},{id:`E`,votes:1e5,seats:1,name:`Candidatura E`}],description:`Ejemplo de reparto D'Hondt con un precio de escaño máximo.
---

Dado un número de votos a candidaturas
y un número de escaños, el máximo precio
por escaño que se podría obtener es el cociente entre dichas cantidades.
Se alcalza en el extraño caso en que los votos de
todas las candidatura son un múltiplo de dicho precio.

Cuando el precio es máximo, 
existe una proporción perfecta
entre los votos y los escaños obtenidos.

Existe tambien un precio mínimo que depende
además de los votos y los escaños,
del número de candidaturas,
y se ilustra en otro [escenario](#theory-minprice)
`},r=e({default:()=>i}),i={name:`Fundamentos: Escenario de precio mínimo`,call:`Ninguna`,circumscription:`Ninguna`,date:`None`,real:!1,seats:20,threshold_percent:0,census:3e6,participation:2e6,abstention:1e6,nullvotes:0,blankvotes:0,candidatures:[{id:`A`,votes:583334,seats:7,name:`Candidatura A`},{id:`B`,votes:583332,seats:6,name:`Candidatura B`},{id:`C`,votes:416667,seats:4,name:`Candidatura C`},{id:`D`,votes:25e4,seats:2,name:`Candidatura D`},{id:`E`,votes:166666,seats:1,name:`Candidatura E`}],description:`Ejemplo de reparto D'Hondt con un precio de escaño mínimo.
---

Dado un número de votos a candidaturas,
el número de candidaturas y
el número de escaños, se puede acotar el 
precio por escaño mínimo que podría dar un reparto D'Hondt.

$$ Precio_{minimo} = { Votos + Candidaturas - 1 \\over Escaños + Candidaturas -1 } $$

Se alcalza en el extraño caso en que a todas las candidaturas
menos a una le falta un voto para alcanzar el siguiente escaño.

Cuando el precio es mínimo,
es cuando hay más votos sin representación,
el sector translúcido de la gráfica de barras,
y por tanto más posibilidad de tener desproporción
entre los votos y los escaños obtenidos.
Aún así no tiene porqué.
La desproporción depende también de la diferencia entre las opciones.

Existe tambien un precio máximo que no depende
del número de candidaturas,
y se ilustra en otro [escenario](#theory-maxprice)
`};export{t as n,r as t};