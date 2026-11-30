
import React from "react";
import {
  Navigate,
  Outlet,
  useLocation,
  useMatches,
} from "react-router-dom";
import { NAV_ITEMS, premiereRouteAutorisee } from "../constants/navigation";
import AucunAcces from "./pages/Auth/AucunAcces";
import { isAdministrateur } from "../utils/privileges";
import { cheminAutorise, estSessionEtape, routeParDefautEtape } from "../constants/sessionEtape";



function hasPrivilege(
  userPrivileges,
  requiredPrivileges = []
) {

  /*
   * Pas de privilèges
   */

  if (!Array.isArray(userPrivileges)) {
    return false;
  }


  /*
   * ADMIN
   */

  if (
    userPrivileges.includes("ADMIN") ||
    userPrivileges.includes("ALL")
  ) {

    return true;
  }


  /*
   * Aucun privilège requis
   */

  if (
    !Array.isArray(requiredPrivileges) ||
    requiredPrivileges.length === 0
  ) {

    return true;
  }


  /*
   * Au moins un privilège demandé
   */

  return requiredPrivileges.some(
    privilege =>
      userPrivileges.includes(privilege)
  );
}



export function ProtectedLayout() {

  const location = useLocation();

  const matches = useMatches();




  const authString =
    localStorage.getItem("auth");




  if (!authString) {

    console.warn(
      "❌ Aucun auth dans localStorage"
    );

    return (
      <Navigate
        to="/etapes"
        replace
        state={{
          from:
            location.pathname +
            location.search,
        }}
      />
    );
  }



  let auth;

  try {

    auth = JSON.parse(authString);

  } catch (error) {

    console.error(
      "❌ Auth invalide dans localStorage",
      error
    );

    localStorage.removeItem("auth");
    localStorage.removeItem("agent");

    return (
      <Navigate
        to="/etapes"
        replace
      />
    );
  }




  if (!auth?.token) {

    console.warn(
      "❌ Aucun JWT trouvé dans auth"
    );

    localStorage.removeItem("auth");

    return (
      <Navigate
        to="/etapes"
        replace
      />
    );
  }


  

  // Session badge sur une étape : seule la liste « etapes » du serveur décide, pas les privilèges LIG
  if (estSessionEtape(auth)) {
    if (cheminAutorise(auth, location.pathname)) {
      return <Outlet />;
    }
    return (
      <Navigate
        to={routeParDefautEtape(auth) || "/etapes"}
        replace
      />
    );
  }

  const privileges =
    Array.isArray(auth.privileges)
      ? auth.privileges
      : [];

  const routeParDefaut =
    auth.admin === true ||
    privileges.includes("ADMIN") ||
    privileges.includes("ALL")
      ? "/"
      : premiereRouteAutorisee(privileges);

  if (!routeParDefaut) {
    return <AucunAcces />;
  }


 

  // Écran Paramètres : administrateur uniquement
  const adminOnly = matches.some((match) => match.handle?.adminOnly);

  if (adminOnly && !isAdministrateur(privileges, NAV_ITEMS)) {
    console.warn("🚫 ACCÈS REFUSÉ (administrateur uniquement)", location.pathname);
    return (
      <Navigate
        to={routeParDefaut}
        replace
        state={{ unauthorized: true, attemptedPath: location.pathname }}
      />
    );
  }

  const protectedMatch =
    [...matches]
      .reverse()
      .find(
        match =>
          match.handle?.privileges
      );


 

  if (!protectedMatch) {

    return <Outlet />;
  }



  const requiredPrivileges =
    protectedMatch.handle.privileges;



  const authorized =
    hasPrivilege(
      privileges,
      requiredPrivileges
    );






 

  if (!authorized) {

    console.warn(
      "🚫 ACCÈS REFUSÉ",
      {
        route:
          location.pathname,

        required:
          requiredPrivileges,

        userPrivileges:
          privileges,
      }
    );


    if (location.pathname === routeParDefaut) {
      return <AucunAcces />;
    }

    return (
      <Navigate
        to={routeParDefaut}
        replace
        state={{
          unauthorized: true,
          attemptedPath:
            location.pathname,
        }}
      />
    );
  }




  return <Outlet />;
}
