"use client"

export const runtime = "edge";

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Separator } from "@/components/ui/separator"
import {
  Plus,
  Search,
  MoreVertical,
  Trash2,
  X,
  Check,
  Edit,
  AlertTriangle,
  Filter,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy
} from "lucide-react"

// Debounce utility to delay fetchProducts calls
const debounce = (func, wait) => {
  let timeout
  return (...args) => {
    clearTimeout(timeout)
    timeout = setTimeout(() => func(...args), wait)
  }
}

export default function Inventory({
  products,
  setProducts,
  showAddForm,
  setShowAddForm,
  showEditForm,
  setShowEditForm,
  editProduct,
  setEditProduct,
  formData,
  setFormData,
  selectedProducts,
  setSelectedProducts,
  showActionsDropdown,
  setShowActionsDropdown,
  searchQuery,
  setSearchQuery,
  filter,
  setFilter,
  currentPage,
  setCurrentPage,
  API_URL,
  showNotification,
  fetchProducts,
  getStockStatus,
  itemsPerPage,
  inventorySearchRef,
  inventoryScannerInputRef,
  token,
  handleLogout
}) {
  const isValidObjectId = (id) => /^[0-9a-fA-F]{24}$/.test(id)

  // Debounced fetchProducts to prevent rapid calls
  const debouncedFetchProducts = debounce(fetchProducts, 500)

  const formatPrice = (price) => {
    return (price || 0).toLocaleString('en-PK', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    })
  }

  const resetForm = () => {
    setFormData({
      title: "",
      description: "",
      category: "",
      price: 0,
      cost: 0,
      sku: "",
      barcode: "",
      trackQuantity: false,
      quantity: 0,
      lowStock: 0,
      supplier: "",
      inventoryLocation: "",
    })
  }

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }))
  }

  const handleSelectProduct = (productId, checked) => {
    setSelectedProducts((prev) => (checked ? [...prev, productId] : prev.filter((id) => id !== productId)))
  }

  const handleSelectAll = (checked) => (checked ? setSelectedProducts(filteredProducts.map((p) => p._id)) : setSelectedProducts([]))

  const copyToClipboard = (text) => navigator.clipboard.writeText(text).then(() => showNotification("Barcode copied to clipboard"), () => showNotification("Failed to copy barcode"))

  const addProduct = async (e) => {
    e.preventDefault()
    // Check for duplicate barcode
    if (formData.barcode) {
      const existingProduct = products.find((p) => p.barcode === formData.barcode)
      if (existingProduct) {
        showNotification("A product with this barcode already exists")
        return
      }
    }
    const formDataToSend = new FormData()
    for (const key in formData) if ((key !== "sku" || formData[key]) && (key !== "barcode" || formData[key])) formDataToSend.append(key, formData[key])
    try {
      const res = await fetch(`${API_URL}/api/products`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${token}` },
        body: formDataToSend
      })
      if (!res.ok) {
        const errorData = await res.json()
        if (errorData.message.includes("Invalid token")) {
          handleLogout()
          throw new Error("Session expired. Please log in again.")
        }
        throw new Error(errorData.message || "Failed to add product")
      }
      const data = await res.json()
      setProducts((prev) => [data.product, ...prev])
      setShowAddForm(false)
      resetForm()
      showNotification(data.message)
      debouncedFetchProducts(token)
    } catch (error) {
      showNotification(`Error adding product: ${error.message}`)
    }
  }

  const updateProduct = async (e) => {
    e.preventDefault()
    // Check for duplicate barcode, excluding the current product
    if (formData.barcode) {
      const existingProduct = products.find((p) => p.barcode === formData.barcode && p._id !== editProduct._id)
      if (existingProduct) {
        showNotification("A product with this barcode already exists")
        return
      }
    }
    const formDataToSend = new FormData()
    for (const key in formData) if ((key !== "sku" || formData[key]) && (key !== "barcode" || formData[key])) formDataToSend.append(key, formData[key])
    try {
      const res = await fetch(`${API_URL}/api/products/${editProduct._id}`, {
        method: "PUT",
        headers: { "Authorization": `Bearer ${token}` },
        body: formDataToSend
      })
      if (!res.ok) {
        const errorData = await res.json()
        if (errorData.message.includes("Invalid token")) {
          handleLogout()
          throw new Error("Session expired. Please log in again.")
        }
        throw new Error(errorData.message || "Failed to update product")
      }
      const data = await res.json()
      setProducts((prevProducts) => prevProducts.map((p) => (p._id === editProduct._id ? data.product : p)))
      setShowEditForm(false)
      setEditProduct(null)
      resetForm()
      showNotification(data.message || "Product updated")
      debouncedFetchProducts(token)
    } catch (error) {
      showNotification(`Error updating product: ${error.message}`)
    }
  }

  const editProductHandler = (product) => {
    setEditProduct(product)
    setFormData({
      title: product.title,
      description: product.description || "",
      category: product.category,
      price: product.price || 0,
      cost: product.cost || 0,
      sku: product.sku || "",
      barcode: product.barcode || "",
      trackQuantity: product.trackQuantity,
      quantity: product.quantity || 0,
      lowStock: product.lowStock || 0,
      supplier: product.supplier || "",
      inventoryLocation: product.inventoryLocation || "",
    })
    setShowEditForm(true)
  }

  const deleteSelectedProducts = async () => {
    if (selectedProducts.length === 0) {
      showNotification("No products selected")
      return
    }
    if (!selectedProducts.every(isValidObjectId)) {
      showNotification("One or more product IDs are invalid")
      return
    }
    try {
      const res = await fetch(`${API_URL}/api/products/delete-multiple`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ ids: selectedProducts })
      })
      if (!res.ok) {
        const errorData = await res.json()
        if (errorData.message.includes("Invalid token")) {
          handleLogout()
          throw new Error("Session expired. Please log in again.")
        }
        throw new Error(errorData.message || "Failed to delete products")
      }
      const data = await res.json()
      setProducts((prev) => prev.filter((p) => !selectedProducts.includes(p._id)))
      setSelectedProducts([])
      showNotification(data.message)
      debouncedFetchProducts(token)
    } catch (error) {
      showNotification(`Error deleting products: ${error.message}`)
    }
    setShowActionsDropdown(false)
  }

  const deleteSingleProduct = async (productId) => {
    if (!isValidObjectId(productId)) {
      showNotification("Invalid product ID")
      return
    }
    try {
      const res = await fetch(`${API_URL}/api/products/delete-multiple`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ ids: [productId] })
      })
      if (!res.ok) {
        const errorData = await res.json()
        if (errorData.message.includes("Invalid token")) {
          handleLogout()
          throw new Error("Session expired. Please log in again.")
        }
        throw new Error(errorData.message || "Failed to delete product")
      }
      const data = await res.json()
      setProducts((prev) => prev.filter((p) => p._id !== productId))
      setShowEditForm(false)
      setEditProduct(null)
      showNotification(data.message)
      debouncedFetchProducts(token)
    } catch (error) {
      showNotification(`Error deleting product: ${error.message}`)
    }
  }

  const filteredProducts = products.filter((p) => {
    const matchesFilter = filter === "low" ? p.trackQuantity && p.quantity <= p.lowStock : filter === "out" ? p.trackQuantity && p.quantity === 0 : true
    if (!searchQuery) return matchesFilter
    const normalizeString = (str) => str.toLowerCase().replace(/[-_\s]+/g, " ").trim()
    const queryTerms = normalizeString(searchQuery).split(" ")
    const title = normalizeString(p.title)
    const barcode = p.barcode ? normalizeString(p.barcode) : ""
    return matchesFilter && queryTerms.every((term) => title.includes(term) || (p.barcode && (p.barcode.toLowerCase() === searchQuery.toLowerCase() || barcode.includes(term))))
  }).slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)

  const totalPages = Math.ceil(products.length / itemsPerPage)
  const startItem = (currentPage - 1) * itemsPerPage + 1
  const endItem = Math.min(currentPage * itemsPerPage, products.length)

  const handleInventorySearch = (value) => {
    setSearchQuery(value)
    setCurrentPage(1)
  }

  const renderProductForm = (isEdit = false) => (
    <Card className="max-w-4xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {isEdit ? <Edit className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
          {isEdit ? "Edit Product" : "Add New Product"}
        </CardTitle>
        <CardDescription>
          {isEdit ? "Update product information" : "Create a new product in your inventory"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={isEdit ? updateProduct : addProduct} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">Product Title *</Label>
                <Input id="title" name="title" value={formData.title} onChange={handleInputChange} placeholder="Enter product title" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category">Category</Label>
                <Input id="category" name="category" value={formData.category} onChange={handleInputChange} placeholder="Enter category" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="price">Price (Rs)</Label>
                  <Input id="price" name="price" type="number" value={formData.price} onChange={handleInputChange} placeholder="0" min="0" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cost">Cost (Rs)</Label>
                  <Input id="cost" name="cost" type="number" value={formData.cost} onChange={handleInputChange} placeholder="0" min="0" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="sku">SKU</Label>
                  <Input id="sku" name="sku" value={formData.sku} onChange={handleInputChange} placeholder="Enter SKU" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="barcode">Barcode</Label>
                  <Input id="barcode" name="barcode" value={formData.barcode} onChange={handleInputChange} onKeyPress={(e) => { if (e.key === "Enter") e.preventDefault() }} placeholder="Enter or scan barcode" />
                </div>
              </div>
            </div>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" name="description" value={formData.description} onChange={handleInputChange} placeholder="Enter product description" rows={4} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="supplier">Supplier</Label>
                  <Input id="supplier" name="supplier" value={formData.supplier} onChange={handleInputChange} placeholder="Enter supplier" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inventoryLocation">Location</Label>
                  <Input id="inventoryLocation" name="inventoryLocation" value={formData.inventoryLocation} onChange={handleInputChange} placeholder="Storage location" />
                </div>
              </div>
            </div>
          </div>
          <Separator />
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <Checkbox id="trackQuantity" checked={formData.trackQuantity} onCheckedChange={(checked) => setFormData((prev) => ({ ...prev, trackQuantity: checked }))} />
              <Label htmlFor="trackQuantity">Track inventory quantity</Label>
            </div>
            {formData.trackQuantity && (
              <div className="grid grid-cols-2 gap-4 pl-6">
                <div className="space-y-2">
                  <Label htmlFor="quantity">Current Quantity</Label>
                  <Input id="quantity" name="quantity" type="number" value={formData.quantity} onChange={handleInputChange} placeholder="0" min="0" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lowStock">Low Stock Alert</Label>
                  <Input id="lowStock" name="lowStock" type="number" value={formData.lowStock} onChange={handleInputChange} placeholder="0" min="0" />
                </div>
              </div>
            )}
          </div>
          <div className="flex justify-end space-x-3 pt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (isEdit) {
                  setShowEditForm(false)
                  setEditProduct(null)
                } else {
                  setShowAddForm(false)
                }
                resetForm()
              }}
            >
              <X className="mr-2 h-4 w-4" /> Cancel
            </Button>
            {isEdit && (
              <Button type="button" variant="destructive" onClick={() => deleteSingleProduct(editProduct._id)}>
                <Trash2 className="mr-2 h-4 w-4" /> Delete Product
              </Button>
            )}
            <Button type="submit">
              <Check className="mr-2 h-4 w-4" /> {isEdit ? "Update Product" : "Save Product"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )

  const renderInventoryList = () => (
    <div className="space-y-6">
      <input
        ref={inventoryScannerInputRef}
        type="text"
        className="absolute w-0 h-0 opacity-0"
        style={{ position: "absolute", left: "-9999px" }}
      />
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold text-gray-900">MapStack</h2>
          <p className="text-gray-600">Manage your products and track inventory levels</p>
        </div>
      </div>
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                <Input
                  ref={inventorySearchRef}
                  value={searchQuery}
                  onChange={(e) => handleInventorySearch(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleInventorySearch(e.target.value)
                    }
                  }}
                  placeholder="Search by name or barcode..."
                  className="pl-10"
                />
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger className="w-40">
                  <Filter className="mr-2 h-4 w-4" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Products</SelectItem>
                  <SelectItem value="low">Low Stock</SelectItem>
                  <SelectItem value="out">Out of Stock</SelectItem>
                </SelectContent>
              </Select>
              <DropdownMenu open={showActionsDropdown} onOpenChange={setShowActionsDropdown}>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    <MoreVertical className="h-4 w-4 mr-2" />
                    Actions
                    {selectedProducts.length > 0 && <Badge variant="secondary" className="ml-2">{selectedProducts.length}</Badge>}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => deleteSelectedProducts()} disabled={selectedProducts.length === 0} className="text-red-600">
                    <Trash2 className="mr-2 h-4 w-4" /> Delete Selected
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setSelectedProducts([])} disabled={selectedProducts.length === 0}>
                    <X className="mr-2 h-4 w-4" /> Clear Selection
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          {filteredProducts.length === 0 && searchQuery && (
            <Alert className="mb-4">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No products match your search criteria.</AlertDescription>
            </Alert>
          )}
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox checked={selectedProducts.length === filteredProducts.length && filteredProducts.length > 0} onCheckedChange={handleSelectAll} />
                  </TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Stock</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProducts.map((product) => {
                  const stockStatus = getStockStatus(product)
                  return (
                    <TableRow key={product._id} className="cursor-pointer hover:bg-gray-50" onClick={() => editProductHandler(product)}>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={selectedProducts.includes(product._id)} onCheckedChange={(checked) => handleSelectProduct(product._id, checked)} />
                      </TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">{product.title}</div>
                          {product.sku && <div className="text-sm text-gray-500">SKU: {product.sku}</div>}
                        </div>
                      </TableCell>
                      <TableCell>{product.category && <Badge variant="outline">{product.category}</Badge>}</TableCell>
                      <TableCell>{product.trackQuantity ? product.quantity : "N/A"}</TableCell>
                      <TableCell className="flex items-center">
                        <Badge variant={stockStatus.variant} className="mr-4">{stockStatus.label}</Badge>
                        {product.barcode && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              copyToClipboard(product.barcode)
                            }}
                            title="Copy barcode"
                            className="ml-auto"
                          >
                            <ClipboardCopy className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                      <TableCell>Rs {formatPrice(product.price)}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            {products.length > itemsPerPage && (
              <div className="flex justify-start mt-4">
                <Button variant="outline" disabled={currentPage === 1} onClick={() => setCurrentPage((prev) => prev - 1)} className="mr-2">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2">{` ${startItem}-${endItem} of ${products.length} `}</span>
                <Button variant="outline" disabled={currentPage === totalPages} onClick={() => setCurrentPage((prev) => prev + 1)}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )

  return (
    <>
      {showAddForm ? renderProductForm(false) : showEditForm ? renderProductForm(true) : renderInventoryList()}
    </>
  )
}