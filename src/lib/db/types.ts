export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      app_users: {
        Row: {
          all_sites: boolean
          code: string | null
          created_at: string
          email: string
          id: string
          is_active: boolean
          name_th: string
        }
        Insert: {
          all_sites?: boolean
          code?: string | null
          created_at?: string
          email: string
          id: string
          is_active?: boolean
          name_th: string
        }
        Update: {
          all_sites?: boolean
          code?: string | null
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name_th?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          at: string
          before: Json | null
          entity: string
          entity_id: string | null
          id: number
          reason: string | null
          site_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          site_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity?: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      item_units: {
        Row: {
          created_at: string
          id: string
          item_id: string
          to_base: number
          unit: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          to_base: number
          unit: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          to_base?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_units_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          category: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          lot_policy: Database["public"]["Enums"]["lot_policy"]
          name_th: string
          reorder_point_branch: number
          reorder_point_central: number
          shelf_life_days: number
          storage: Database["public"]["Enums"]["storage_type"]
          updated_at: string
        }
        Insert: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          category: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          lot_policy: Database["public"]["Enums"]["lot_policy"]
          name_th: string
          reorder_point_branch?: number
          reorder_point_central?: number
          shelf_life_days: number
          storage: Database["public"]["Enums"]["storage_type"]
          updated_at?: string
        }
        Update: {
          base_unit?: Database["public"]["Enums"]["base_unit"]
          category?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          lot_policy?: Database["public"]["Enums"]["lot_policy"]
          name_th?: string
          reorder_point_branch?: number
          reorder_point_central?: number
          shelf_life_days?: number
          storage?: Database["public"]["Enums"]["storage_type"]
          updated_at?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name_th: string
          site_id: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name_th: string
          site_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name_th?: string
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_menus: {
        Row: {
          created_at: string
          id: string
          name_th: string
          pos_menu_code: string
          price_thb: number | null
          recipe_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name_th: string
          pos_menu_code: string
          price_thb?: number | null
          recipe_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name_th?: string
          pos_menu_code?: string
          price_thb?: number | null
          recipe_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_menus_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_ingredients: {
        Row: {
          entered_qty: number
          entered_unit: string
          id: string
          item_id: string
          qty: number
          recipe_version_id: string
        }
        Insert: {
          entered_qty: number
          entered_unit: string
          id?: string
          item_id: string
          qty: number
          recipe_version_id: string
        }
        Update: {
          entered_qty?: number
          entered_unit?: string
          id?: string
          item_id?: string
          qty?: number
          recipe_version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_ingredients_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_ingredients_recipe_version_id_fkey"
            columns: ["recipe_version_id"]
            isOneToOne: false
            referencedRelation: "recipe_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_option_adjustments: {
        Row: {
          entered_qty: number | null
          entered_unit: string | null
          id: string
          item_id: string
          position: number
          qty: number | null
          recipe_option_id: string
          replace_item_id: string | null
          type: Database["public"]["Enums"]["recipe_adjustment_type"]
        }
        Insert: {
          entered_qty?: number | null
          entered_unit?: string | null
          id?: string
          item_id: string
          position: number
          qty?: number | null
          recipe_option_id: string
          replace_item_id?: string | null
          type: Database["public"]["Enums"]["recipe_adjustment_type"]
        }
        Update: {
          entered_qty?: number | null
          entered_unit?: string | null
          id?: string
          item_id?: string
          position?: number
          qty?: number | null
          recipe_option_id?: string
          replace_item_id?: string | null
          type?: Database["public"]["Enums"]["recipe_adjustment_type"]
        }
        Relationships: [
          {
            foreignKeyName: "recipe_option_adjustments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_option_adjustments_recipe_option_id_fkey"
            columns: ["recipe_option_id"]
            isOneToOne: false
            referencedRelation: "recipe_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_option_adjustments_replace_item_id_fkey"
            columns: ["replace_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_options: {
        Row: {
          created_at: string
          id: string
          name_th: string
          pos_option_code: string
          price_thb: number
          recipe_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name_th: string
          pos_option_code: string
          price_thb?: number
          recipe_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name_th?: string
          pos_option_code?: string
          price_thb?: number
          recipe_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_options_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_versions: {
        Row: {
          change_reason: string | null
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          recipe_id: string
          version: number
        }
        Insert: {
          change_reason?: string | null
          created_at?: string
          created_by?: string | null
          effective_from: string
          id?: string
          recipe_id: string
          version: number
        }
        Update: {
          change_reason?: string | null
          created_at?: string
          created_by?: string | null
          effective_from?: string
          id?: string
          recipe_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "recipe_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_versions_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          code: string
          created_at: string
          id: string
          name_th: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          name_th: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name_th?: string
          updated_at?: string
        }
        Relationships: []
      }
      sites: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          is_pilot: boolean
          name_th: string
          timezone: string
          type: Database["public"]["Enums"]["site_type"]
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          name_th: string
          timezone?: string
          type: Database["public"]["Enums"]["site_type"]
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          name_th?: string
          timezone?: string
          type?: Database["public"]["Enums"]["site_type"]
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sites: {
        Row: {
          site_id: string
          user_id: string
        }
        Insert: {
          site_id: string
          user_id: string
        }
        Update: {
          site_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_sites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_item: {
        Args: {
          p_base_unit: Database["public"]["Enums"]["base_unit"]
          p_category: string
          p_code: string
          p_lot_policy: Database["public"]["Enums"]["lot_policy"]
          p_name_th: string
          p_reorder_point_branch: number
          p_reorder_point_central: number
          p_shelf_life_days: number
          p_storage: Database["public"]["Enums"]["storage_type"]
        }
        Returns: string
      }
      create_recipe: {
        Args: { p_code: string; p_name_th: string }
        Returns: string
      }
      create_recipe_version: {
        Args: {
          p_change_reason?: string
          p_effective_from: string
          p_ingredients: Json
          p_recipe_id: string
        }
        Returns: string
      }
      delete_item_unit: {
        Args: { p_item_id: string; p_reason?: string; p_unit: string }
        Returns: undefined
      }
      delete_recipe_option: {
        Args: { p_option_id: string; p_reason?: string }
        Returns: undefined
      }
      explode_menu: {
        Args: {
          p_at?: string
          p_menu_code: string
          p_option_codes?: string[]
          p_qty?: number
        }
        Returns: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          item_code: string
          item_id: string
          qty: number
          recipe_code: string
          recipe_id: string
          recipe_version_id: string
          version: number
        }[]
      }
      map_menu: {
        Args: {
          p_pos_menu_code: string
          p_reason?: string
          p_recipe_id: string
        }
        Returns: string
      }
      save_item_unit: {
        Args: {
          p_item_id: string
          p_reason?: string
          p_to_base: number
          p_unit: string
        }
        Returns: string
      }
      save_pos_menu: {
        Args: {
          p_name_th: string
          p_pos_menu_code: string
          p_price_thb: number
          p_reason?: string
          p_recipe_id: string
        }
        Returns: string
      }
      save_recipe_option: {
        Args: {
          p_adjustments: Json
          p_name_th: string
          p_pos_option_code: string
          p_price_thb: number
          p_reason?: string
          p_recipe_id: string
        }
        Returns: string
      }
      to_base: {
        Args: { p_item_id: string; p_qty: number; p_unit: string }
        Returns: number
      }
      update_item: {
        Args: {
          p_category: string
          p_is_active: boolean
          p_item_id: string
          p_lot_policy: Database["public"]["Enums"]["lot_policy"]
          p_name_th: string
          p_reason?: string
          p_reorder_point_branch: number
          p_reorder_point_central: number
          p_shelf_life_days: number
          p_storage: Database["public"]["Enums"]["storage_type"]
        }
        Returns: undefined
      }
      update_recipe: {
        Args: { p_name_th: string; p_reason?: string; p_recipe_id: string }
        Returns: undefined
      }
      update_recipe_version: {
        Args: {
          p_change_reason?: string
          p_effective_from: string
          p_ingredients: Json
          p_version_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "purchasing_manager"
        | "approver"
        | "warehouse_staff"
        | "branch_manager"
        | "branch_staff"
        | "executive"
      base_unit: "g" | "ml" | "pc"
      lot_policy: "FEFO" | "FIFO"
      recipe_adjustment_type: "add" | "remove" | "replace"
      site_type: "central" | "branch"
      storage_type: "cold" | "frozen" | "dry"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "admin",
        "purchasing_manager",
        "approver",
        "warehouse_staff",
        "branch_manager",
        "branch_staff",
        "executive",
      ],
      base_unit: ["g", "ml", "pc"],
      lot_policy: ["FEFO", "FIFO"],
      recipe_adjustment_type: ["add", "remove", "replace"],
      site_type: ["central", "branch"],
      storage_type: ["cold", "frozen", "dry"],
    },
  },
} as const

