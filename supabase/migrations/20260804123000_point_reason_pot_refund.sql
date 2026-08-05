-- Kynn 0030 — nouveau motif de grand livre : remboursement de cagnotte.
--
-- Migration volontairement réduite à cette seule ligne : `alter type ... add
-- value` ne peut pas être suivi d'un usage de la valeur dans la même
-- transaction. La 0031 s'en sert, celle-ci se contente de la créer.
--
-- Une cagnotte annulée doit rendre ses points à ceux qui ont versé. Sans motif
-- dédié, le remboursement serait indiscernable d'une contribution dans le grand
-- livre d'un enfant, qui est justement l'écran où il vérifie qu'on ne lui a rien
-- pris sans raison.
--
-- Down : impossible sans recréer le type. Une valeur d'enum inutilisée ne coûte
--        rien ; ne pas tenter de la retirer.

alter type public.point_reason add value if not exists 'pot_refund';
